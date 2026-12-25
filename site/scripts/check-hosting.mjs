// Fails the build when what is served would differ from what the site promises. Run after
// `astro build`, beside check-links.mjs:
// - every built page carries the one Cloudflare Web Analytics beacon, with the site's token and
//   `spa: false`, so no page goes uncounted and none is counted twice;
// - the 404 page that wrangler.jsonc's not_found_handling serves exists, and is kept out of search;
// - the headers file Workers assets reads is in the build.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { ANALYTICS_TOKEN } from "../src/repo-docs.ts";

/** The settings in a beacon's data-cf-beacon attribute, as the HTML encodes it; empty if unreadable. */
function settingsOf(attribute) {
  const text = attribute
    .replace(/&quot;|&#34;|&#x22;/gi, '"')
    .replace(/&#39;|&#x27;|&apos;/gi, "'")
    .replace(/&amp;/g, "&");
  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
}

const out = fileURLToPath(new URL("../dist/", import.meta.url));
const problems = [];

const pages = readdirSync(out, { recursive: true })
  .map((file) => String(file).split(sep).join("/"))
  .filter((file) => file.endsWith(".html"));
for (const page of pages) {
  const html = readFileSync(join(out, page), "utf8");
  // The script tags that load the beacon, not a page's words about it.
  const scripts = [...html.matchAll(/<script\b[^>]*\bsrc="https:\/\/static\.cloudflareinsights\.com\/beacon\.min\.js"[^>]*>/g)];
  const beacons = scripts.length;
  const settings = scripts.map(([tag]) => settingsOf(/\bdata-cf-beacon="([^"]*)"/.exec(tag)?.[1] ?? ""));
  if (beacons !== 1) problems.push(`${page}: ${beacons} analytics beacons, not 1 (layouts/Base.astro)`);
  else if (settings[0].token !== ANALYTICS_TOKEN)
    problems.push(`${page}: the beacon's token is not ANALYTICS_TOKEN (src/repo-docs.ts)`);
  else if (settings[0].spa !== false)
    problems.push(`${page}: the beacon counts a click on a # link as a page (layouts/Base.astro's spa)`);
}
if (!pages.includes("404.html")) problems.push("404.html is not built (src/pages/404.astro)");
else if (!readFileSync(join(out, "404.html"), "utf8").includes('<meta name="robots" content="noindex">'))
  problems.push("404.html is not marked noindex (layouts/Base.astro's notFound)");
if (!existsSync(join(out, "_headers"))) problems.push("_headers is not in the build (public/_headers)");

if (problems.length > 0) {
  console.error(`check-hosting: ${problems.length} problem(s)\n${problems.map((p) => `  ${p}`).join("\n")}`);
  process.exit(1);
}
console.log(`check-hosting: ${pages.length} pages, each with the one analytics beacon; 404 page and headers built`);
