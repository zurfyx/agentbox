# Agentbox website

The landing page and the docs, built with [Astro](https://astro.build) as
static pages and served by Cloudflare Workers as static assets, at
agentbox.rovira.sh. Workers Builds builds and deploys every push to `main`, and
every other branch gets a preview; `wrangler.jsonc` says how.

```sh
cd site
npm install
npm run dev       # http://localhost:4321
npm run build     # static output in dist/, then the link and hosting checks
npx wrangler dev  # dist/ as Cloudflare serves it, http://localhost:8787
```

## Hosting

`wrangler.jsonc` serves `dist/` at the site's one address, without trailing
slashes, with `src/pages/404.astro` for an address the site does not have.
`public/_headers` holds the headers every answer carries.
`tests/site-hosting.test.mjs` holds both to the site's own settings, and
`scripts/check-hosting.mjs` fails the build when a page lacks the analytics
beacon, carries two, or has one without `spa: false`.

Every page carries Cloudflare Web Analytics' beacon (`src/layouts/Base.astro`,
with the token in `src/repo-docs.ts`): page views and Core Web Vitals, with no
cookies. It is the only one: the rovira.sh zone's Web Analytics is set to JS
Snippet installation, so Cloudflare injects nothing, and each site in the zone
carries its own beacon. The build can't see the zone, so
`.github/workflows/live-site.yml` checks the served pages every day and after
every push to `main`: one beacon, and HTML compressed.

## Release data

Version numbers, digests, sizes, and checksums are never typed into the page.
At build time `src/lib/release.ts` reads the version the Homebrew tap serves,
that release's provenance record, and `release-inputs.json` at the release's
source commit. None of those requests use the rate-limited GitHub API.

If any request fails or returns something unexpected, the build falls back to
`src/data/release-snapshot.json` and logs a warning instead of failing. Refresh
the snapshot with `npm run snapshot`.

The page only changes when it is rebuilt, so a new release appears after the
next deployment.

## Docs

The docs pages are the repository's own Markdown, rendered in place:
`README.md` at `/docs` and each `docs/<page>.md` at `/docs/<page>`, with a
Markdown copy at the same address plus `.md`, `/llms.txt`, `/llms-full.txt` and
`/sitemap.xml`. The sidebar is the README's "Documentation" section
(`src/repo-docs.ts`): a new page is a new row there, and the build fails while
a page in `docs/` is not listed. Links between the files become site addresses,
and links to other files go to GitHub (`src/rewrite-links.ts`).

`scripts/check-links.mjs` runs after every build and fails it when a link or an
anchor is broken, or when a heading loses the id GitHub gives it.

## Copy

The landing page restates `README.md` and `docs/`. When public behavior changes there,
update the matching copy in `src/pages/index.astro`. The `agentbox info`
transcript in `src/components/Transcript.astro` mirrors the format printed by
`libexec/host.sh`.
