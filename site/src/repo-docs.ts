// The docs pages are the repository's own Markdown, rendered in place: README.md at /docs and
// each docs/<page>.md at /docs/<page>. GitHub shows the same files, so neither copy repeats the
// other. The sidebar is the README's "Documentation" section: each `###` heading is a group, and
// the table under it lists the group's pages, in order, with their labels. A new page is a new
// row there; nothing here changes.
//
// Plain TypeScript with erasable types only, so scripts/check-links.mjs can import it in Node.
import { readFileSync, readdirSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { REPOSITORY_URL } from "./lib/release.ts";

export { REPOSITORY_URL };

/** The site's one address: astro.config.mjs's `site`, the sitemap and llms.txt name it. */
export const SITE = "https://agentbox.rovira.sh";

/**
 * The site's Cloudflare Web Analytics token: public, it names the site the page views are counted
 * for. Every page carries the one beacon (layouts/Base.astro); scripts/check-hosting.mjs fails the
 * build when a built page has none or two, or one without `spa: false`.
 */
export const ANALYTICS_TOKEN = "c0ce43c21e824e34b3c43df7b74e7128";

/**
 * The repository's root, one level above the site. Inside the build, where this file is bundled
 * elsewhere, astro.config.mjs passes it in (REPO_ROOT); run directly, it is found from this file.
 */
const given = (import.meta as { env?: Record<string, string | undefined> }).env?.REPO_ROOT;
export const root: URL = given ? pathToFileURL(given) : new URL("../../", import.meta.url);

export interface NavPage {
  label: string;
  /** The source file, from the repository's root. */
  file: string;
  /** Its address on the site. */
  link: string;
  /** What to read it for: the table's second column. */
  about: string;
}
export interface NavGroup {
  label: string;
  pages: NavPage[];
}

/** A file of the repository, with Windows line endings made plain. */
export const read = (file: string): string => readFileSync(new URL(file, root), "utf8").replaceAll("\r\n", "\n");

/** Every Markdown page in docs/, from the repository's root. */
export function docsFiles(): string[] {
  return readdirSync(new URL("docs/", root))
    .filter((name) => name.endsWith(".md"))
    .sort()
    .map((name) => `docs/${name}`);
}

/** A page's address on the site, or undefined for a file that is not a page. */
export function sitePath(file: string): string | undefined {
  if (file === "README.md") return "/docs";
  const page = /^docs\/([^/]+)\.md$/.exec(file);
  return page ? `/docs/${page[1]}` : undefined;
}

/**
 * Inline Markdown as the text GitHub reads in it: links reduced to their words, code and
 * emphasis to their content. An underscore inside a word (`AGENTBOX_HOME`) is kept.
 */
export function plain(markdown: string): string {
  return outsideCode(markdown, (text) =>
    text
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/(^|[^\w*])(\*\*|__|\*|_)(?=\S)([^]*?\S)\2(?![\w*])/g, "$1$3"),
  )
    .replace(/(`+)\s?([^]*?[^`])\s?\1(?!`)/g, "$2")
    .replace(/\s+/g, " ")
    .trim();
}

/** Applies `change` to the text outside inline code spans (`a`, ``a ` b``), keeping the spans. */
export function outsideCode(text: string, change: (text: string) => string): string {
  const spans: string[] = [];
  const held = text.replace(/(`+)[^]*?[^`]\1(?!`)/g, (span) => `\u0000${spans.push(span) - 1}\u0000`);
  return change(held).replace(/\u0000(\d+)\u0000/g, (_, index) => spans[Number(index)]);
}

/**
 * Each line of a Markdown file, and whether it is fenced code (its fences included). A fence
 * closes on a line of its own character, at least as long, with nothing after it. The one reading
 * of fences for titles, descriptions, Markdown copies and the link check.
 */
export function markdownLines(markdown: string): { line: string; code: boolean }[] {
  let fence: string | null = null;
  return markdown.split("\n").map((line) => {
    const marker = /^\s*(`{3,}|~{3,})(.*)$/.exec(line);
    if (marker && fence === null) {
      fence = marker[1];
      return { line, code: true };
    }
    if (fence !== null) {
      if (marker && marker[1][0] === fence[0] && marker[1].length >= fence.length && marker[2].trim() === "") fence = null;
      return { line, code: true };
    }
    return { line, code: false };
  });
}

/** The text with its fenced code blocks blanked: what is prose, for titles and descriptions. */
function prose(markdown: string): string {
  return markdownLines(markdown)
    .map(({ line, code }) => (code ? "" : line))
    .join("\n");
}

let navCache: { readme: string; files: string; groups: NavGroup[] } | undefined;

/**
 * The sidebar, read from the README's Documentation section as GitHub shows it. Throws, naming
 * the fix, when the section is missing, a row does not link a page in docs/, or a page in docs/
 * is not listed: the README is the one list of published pages. Parsed again only when the
 * README or docs/ changes.
 */
export function docsNav(readme = read("README.md"), files = docsFiles()): NavGroup[] {
  const key = files.join("\n");
  if (navCache?.readme === readme && navCache.files === key) return navCache.groups;
  const lines = readme.replaceAll("\r\n", "\n").split("\n").map((line) => line.trimEnd());
  const start = lines.findIndex((line) => line === "## Documentation");
  if (start === -1) throw new Error('README.md has no "## Documentation" section: the sidebar is read from it');
  const end = lines.findIndex((line, index) => index > start && /^## /.test(line));
  const section = lines.slice(start + 1, end === -1 ? undefined : end);
  const groups: NavGroup[] = [
    { label: "Overview", pages: [{ label: "Introduction", file: "README.md", link: "/docs", about: intro(readme) }] },
  ];
  for (const line of section) {
    const heading = /^### (.+)$/.exec(line);
    if (heading) {
      groups.push({ label: heading[1].trim(), pages: [] });
      continue;
    }
    const row = /^\|\s*\[([^\]]+)\]\(([^)\s]+)\)\s*\|\s*(.*?)\s*\|$/.exec(line);
    if (!row) continue;
    const [, label, file, about] = row;
    const link = sitePath(file);
    if (!link || file === "README.md") {
      throw new Error(`README.md, Documentation: "${label}" links ${file}, which is not a page in docs/`);
    }
    if (groups.length === 1) throw new Error(`README.md, Documentation: "${label}" comes before any ### group`);
    groups.at(-1)!.pages.push({ label, file, link, about: plain(about) });
  }
  const listed = groups.flatMap((group) => group.pages.map((page) => page.file));
  const missing = files.filter((file) => !listed.includes(file));
  if (missing.length > 0) {
    throw new Error(
      `README.md, Documentation: ${missing.join(", ")} ${missing.length > 1 ? "are" : "is"} not listed: add a row for each page in docs/`,
    );
  }
  const twice = listed.filter((file, index) => listed.indexOf(file) !== index);
  if (twice.length > 0) throw new Error(`README.md, Documentation: ${twice.join(", ")} listed twice`);
  navCache = { readme, files: key, groups: groups.filter((group) => group.pages.length > 0) };
  return navCache.groups;
}

/** The README's opening paragraph, in plain text: the Introduction's description. */
function intro(readme: string): string {
  const paragraph = prose(readme)
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .find((block) => block !== "" && !/^(#|\||[-*+] |\d+\. |>|<|!?\[!\[)/.test(block));
  return plain(paragraph ?? "");
}

/** A page's title: its first `# ` heading outside code. */
export function titleOf(markdown: string): string {
  const heading = /^# (.+)$/m.exec(prose(markdown));
  return heading ? plain(heading[1]) : "Agentbox";
}

/** A page's description: its first paragraph of prose. */
export function descriptionOf(markdown: string): string {
  return intro(markdown);
}

/**
 * Where a link in a page of the repository leads once the page is published: another page goes
 * to its site address (or its Markdown copy, with `markdown`), any other file of the repository
 * to that file on GitHub. A link with a scheme, or a same-page anchor, is left as it is.
 */
export function resolveLink(target: string, file: string, { markdown = false, image = false } = {}): string {
  if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith("#") || target.startsWith("//")) return target;
  const at = target.indexOf("#");
  const path = at === -1 ? target : target.slice(0, at);
  const hash = at === -1 ? undefined : target.slice(at + 1);
  // As GitHub reads it: relative to the file, or, from "/", to the repository's root.
  const url = new URL(path, new URL(file, "https://repo.invalid/"));
  const resolved = url.pathname.slice(1);
  const query = url.search;
  let decoded = resolved;
  try {
    decoded = decodeURI(resolved);
  } catch {
    // A malformed escape is left as written, for the link check to report.
  }
  const anchor = hash ? `#${hash}` : "";
  // An image is the file itself, from the repository: GitHub's /blob/ page is HTML.
  if (image) return `https://raw.githubusercontent.com/${REPOSITORY_URL.replace("https://github.com/", "")}/main/${resolved}${query}`;
  const page = sitePath(decoded);
  if (page) return markdown ? `${SITE}${page}.md${anchor}` : `${page}${anchor}`;
  return `${REPOSITORY_URL}/blob/main/${resolved}${query}${anchor}`;
}

/**
 * A page's Markdown as published at its address plus .md: its links made to work from there,
 * inline (`[a](b "title")`, `<b>`) and as definitions (`[a]: b`). Code, fenced or inline, is
 * shown as it is in the file.
 */
export function publishedMarkdown(file: string, text = read(file)): string {
  const link = (target: string, image = false) => resolveLink(target, file, { markdown: true, image });
  return markdownLines(text)
    .map(({ line, code }) => {
      if (code) return line;
      // A definition ([a]: b, [a]: <b c> "title"); a footnote ([^1]: text) or prose is not one.
      const definition = /^(\s{0,3}\[(?!\^)[^\]]+\]:\s*)(?:<([^>]+)>|(\S+))(\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?\s*$/.exec(line);
      if (definition) {
        const [, open, bracketed, bare, title = ""] = definition;
        return bracketed !== undefined ? `${open}<${link(bracketed)}>${title}` : `${open}${link(bare)}${title}`;
      }
      return outsideCode(line, (part) =>
        part.replace(
          /(!?)(\[[^\]]*\]\(\s*<?)([^\s)>]+)(>?(?:\s+(?:"[^"]*"|'[^']*'))?\s*\))/g,
          (_, bang, open, target, close) => `${bang}${open}${link(target, bang === "!")}${close}`,
        ),
      );
    })
    .join("\n");
}
