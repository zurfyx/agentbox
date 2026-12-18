// Fails the build when the site breaks a link or an anchor. Run after `astro build`:
// - every docs page is built: the README's Documentation section lists every docs/*.md, and
//   each is at its address, with its Markdown copy;
// - every heading of the repository's Markdown keeps the id GitHub gives it, so a link copied
//   from GitHub works on the site and the other way round;
// - every same-site link in a page points at a page or file that exists, and at a heading on it
//   when it has a #;
// - every site link in llms.txt, llms-full.txt and the Markdown copies does the same.
import { readFileSync, readdirSync } from "node:fs";
import { join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import GithubSlugger from "github-slugger";
import { SITE, docsFiles, docsNav, markdownLines, plain, read, sitePath } from "../src/repo-docs.ts";

const out = fileURLToPath(new URL("../dist/", import.meta.url));
const problems = [];

const built = new Set(readdirSync(out, { recursive: true }).map((file) => String(file).split(sep).join("/")));
// A malformed %-escape is a broken link to report, not a reason to stop.
const decode = (text) => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
};
const html = new Map(
  [...built]
    .filter((file) => file.endsWith(".html"))
    .map((file) => {
      const text = readFileSync(join(out, file), "utf8");
      return [file, { text, ids: new Set([...text.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1])) }];
    }),
);
// Pages are folders linked without a trailing slash: /docs/usage is docs/usage/index.html.
const pageAt = (path) => {
  const at = decode(path).replace(/^\/|\/$/g, "");
  return html.get(at) ?? html.get(at === "" ? "index.html" : `${at}/index.html`);
};
const fileAt = (path) => built.has(decode(path).replace(/^\//, ""));

/** A URL, or null when it cannot be read: reported, not thrown. */
function parse(where, raw, base) {
  try {
    return new URL(raw, base);
  } catch {
    problems.push(`${where}: ${raw} is not a URL`);
    return null;
  }
}

/** Whether a same-site URL leads somewhere: a page (and its heading), or a built file. */
function check(where, url) {
  if (url.pathname.startsWith("/_astro/")) return;
  const page = pageAt(url.pathname);
  if (page) {
    const id = decode(url.hash.slice(1));
    if (id && !page.ids.has(id)) problems.push(`${where}: links to ${url.pathname}${url.hash}, which has no such heading`);
    return;
  }
  if (fileAt(url.pathname)) {
    // A page's Markdown copy: its heading is checked on the page it copies.
    const copy = /^(.*)\.md$/.exec(url.pathname);
    if (copy && url.hash) check(where, new URL(`${copy[1]}${url.hash}`, SITE));
    return;
  }
  problems.push(`${where}: links to ${url.pathname}, which is not on the site`);
}

// 1. Every docs page and its Markdown copy is built, and the sidebar lists every page.
let nav = [];
try {
  nav = docsNav();
} catch (error) {
  problems.push(error.message);
}
for (const file of ["README.md", ...docsFiles()]) {
  const path = sitePath(file);
  if (!pageAt(path)) problems.push(`${file}: no page at ${path}`);
  if (!fileAt(`${path}.md`)) problems.push(`${file}: no Markdown copy at ${path}.md`);
}

// 2. GitHub's ids: each heading's text through github-slugger, as GitHub computes them.
let headings = 0;
for (const file of ["README.md", ...docsFiles()]) {
  const page = pageAt(sitePath(file));
  if (!page) continue;
  const slugger = new GithubSlugger();
  for (const { line, code } of markdownLines(read(file))) {
    if (code) continue;
    const heading = /^(#{1,6})\s+(.+?)\s*#*$/.exec(line);
    if (!heading) continue;
    const id = slugger.slug(plain(heading[2]));
    if (heading[1].length === 1) continue;
    headings += 1;
    if (!page.ids.has(id)) problems.push(`${file}: no #${id} on ${sitePath(file)} (GitHub's id for "${heading[2]}")`);
  }
}

// 3. Same-site links in every page.
let links = 0;
for (const [file, { text }] of html) {
  const base = new URL(`/${file.replace(/(^|\/)index\.html$/, "")}`, SITE);
  for (const [, raw] of text.matchAll(/<a\s[^>]*href="([^"]+)"/g)) {
    const url = parse(file, raw.replaceAll("&amp;", "&"), base);
    if (!url || url.origin !== new URL(SITE).origin) continue;
    links += 1;
    check(file, url);
  }
}

// 4. Site links in what assistants read: every address of the site outside code, in any form.
const sitePattern = new RegExp(`${SITE.replace(/[.]/g, "\\.")}[^\\s)>"'\\]]*`, "g");
for (const file of [...built].filter((name) => /\.(md|txt)$/.test(name))) {
  const text = markdownLines(readFileSync(join(out, file), "utf8"))
    .filter(({ code }) => !code)
    .map(({ line }) => line.replace(/(`+)[^]*?[^`]\1(?!`)/g, ""))
    .join("\n");
  for (const [raw] of text.matchAll(sitePattern)) {
    const url = parse(file, raw.replace(/[.,;:]+$/, ""));
    if (!url) continue;
    links += 1;
    check(file, url);
  }
}

if (problems.length > 0) {
  console.error(`The site has ${problems.length} broken link${problems.length > 1 ? "s" : ""} or page${problems.length > 1 ? "s" : ""}:`);
  console.error(problems.map((problem) => `- ${problem}`).join("\n"));
  process.exit(1);
}
const pages = nav.flatMap((group) => group.pages).length;
console.log(`Links: ${links} checked, ${headings} headings keep GitHub's ids, ${pages} docs pages in the sidebar.`);
