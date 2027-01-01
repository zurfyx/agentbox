// The site's hosting (site/wrangler.jsonc, site/public/_headers) against what the site says of
// itself, so the two cannot drift: the address production answers on is the site's one address,
// pages are served as the build writes and links them, and every answer carries the headers.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { ROOT } from "./helpers.mjs";

const read = (path) => readFileSync(resolve(ROOT, path), "utf8");
// The site's one address, read as text: the root tests import no TypeScript.
const SITE = /^export const SITE = "([^"]+)";$/m.exec(read("site/src/repo-docs.ts"))?.[1];

/** JSON with comments and trailing commas, as wrangler reads it. Strings are kept as they are. */
function jsonc(text) {
  // A string, a comment of either kind, or one other character.
  const parts = [...text.matchAll(/"(?:[^"\\]|\\.)*"|\/\/[^\n]*|\/\*[\s\S]*?\*\/|[\s\S]/g)]
    .map(([part]) => part)
    .filter((part) => !part.startsWith("//") && !part.startsWith("/*"));
  // A comma whose next part, past white space, closes an object or an array is a trailing one.
  const kept = parts.filter((part, at) => {
    if (part !== ",") return true;
    const next = parts.slice(at + 1).find((after) => !/^\s$/.test(after));
    return next !== "}" && next !== "]";
  });
  return JSON.parse(kept.join(""));
}

const config = jsonc(read("site/wrangler.jsonc"));
const host = new URL(SITE).host;

test("production answers on the site's one address, and nowhere else", () => {
  assert.equal(config.routes.length, 1);
  const [route] = config.routes;
  assert.equal(route.pattern, `${host}/*`);
  assert.ok(host.endsWith(`.${route.zone_name}`), `${route.zone_name} is not ${host}'s zone`);
  assert.equal(config.workers_dev, false);
  assert.match(read("site/astro.config.mjs"), /\bsite: SITE,/);
});

test("every request reaches the script first, which sends plain HTTP to HTTPS", async () => {
  assert.equal(config.main, "./worker.js");
  assert.equal(config.assets.binding, "ASSETS");
  assert.equal(config.assets.run_worker_first, true);
  const { default: worker } = await import("../site/worker.js");
  const served = [];
  const answers = {
    "/docs/usage": () => new Response("page", { headers: { "content-type": "text/html", "cache-control": "public, max-age=0" } }),
    "/og.png": () => new Response("png", { headers: { "content-type": "image/png", "cache-control": "public, max-age=0" } }),
  };
  const env = {
    ASSETS: { fetch: async (request) => (served.push(request.url), answers[new URL(request.url).pathname]()) },
  };

  const redirect = await worker.fetch(new Request(`http://${host}/docs/usage?x=1`), env);
  assert.equal(redirect.status, 308);
  assert.equal(redirect.headers.get("location"), `https://${host}/docs/usage?x=1`);
  assert.deepEqual(served, []);

  const page = await worker.fetch(new Request(`https://${host}/docs/usage?x=1`), env);
  assert.equal(await page.text(), "page");
  assert.deepEqual(served, [`https://${host}/docs/usage?x=1`]);
  // A page is the build's answer as it is: nothing marks it no-transform, which would stop
  // Cloudflare compressing it.
  assert.equal(page.headers.get("cache-control"), "public, max-age=0");

  const image = await worker.fetch(new Request(`https://${host}/og.png`), env);
  assert.equal(image.headers.get("cache-control"), "public, max-age=0");
});

test("pages are served as the build writes them, without a trailing slash", () => {
  assert.equal(config.assets.directory, "./dist");
  assert.match(read("site/astro.config.mjs"), /trailingSlash: "never"/);
  assert.equal(config.assets.html_handling, "drop-trailing-slash");
  assert.equal(config.assets.not_found_handling, "404-page");
  assert.ok(existsSync(resolve(ROOT, "site/src/pages/404.astro")), "site/src/pages/404.astro is missing");
});

test("every answer carries the site's security headers", () => {
  const headers = read("site/public/_headers");
  // A page marked no-transform would not be compressed (site/README.md, "Hosting").
  assert.doesNotMatch(headers, /no-transform/i);
  const all = headers.split(/^\/_astro\/\*$/m)[0];
  // The lines under `/*`, up to the next blank line: the headers every path gets.
  const every = /^\/\*\n((?: {2}.*\n?)*)/m.exec(all)?.[1].split("\n").map((line) => line.trim()) ?? [];
  for (const header of [
    "Strict-Transport-Security: max-age=63072000",
    "X-Content-Type-Options: nosniff",
    "Referrer-Policy: strict-origin-when-cross-origin",
    "X-Frame-Options: DENY",
    "Permissions-Policy: camera=(), microphone=(), geolocation=()",
  ]) {
    assert.ok(every.includes(header), header);
  }
  assert.match(headers, /^\/_astro\/\*\n  Cache-Control: public, max-age=31536000, immutable$/m);
});

test("no other host's config is left in the repository", () => {
  for (const path of ["vercel.json", "site/vercel.json"]) assert.ok(!existsSync(resolve(ROOT, path)), path);
});

test("the footer names the author, and links the author's site", () => {
  assert.match(
    read("site/src/layouts/Base.astro"),
    /© \{new Date\(\)\.getFullYear\(\)\} <a href="https:\/\/rovira\.sh">Gerard Rovira<\/a> · /,
  );
});
