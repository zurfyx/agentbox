import { fileURLToPath } from "node:url";
import { unified } from "@astrojs/markdown-remark";
import { defineConfig, fontProviders } from "astro/config";
import { SITE } from "./src/repo-docs.ts";
import { rewriteRepoLinks } from "./src/rewrite-links.ts";

export default defineConfig({
  // The site's one address (src/repo-docs.ts): canonical links, the sitemap and llms.txt name it.
  site: SITE,
  trailingSlash: "never",
  // /docs/usage is docs/usage/index.html, linked without a trailing slash.
  build: { format: "directory" },
  markdown: {
    // Code in GitHub's colours, light or dark with the page (docs.css switches them).
    shikiConfig: { themes: { light: "github-light", dark: "github-dark" }, defaultColor: "light" },
    // The repository's Markdown, rendered as GitHub renders it: tables, no curled quotes, and
    // links between pages made into site addresses (src/rewrite-links.ts).
    processor: unified({ gfm: true, smartypants: false, rehypePlugins: [rewriteRepoLinks] }),
  },
  // The repository's root, for src/repo-docs.ts once it is bundled elsewhere.
  vite: {
    define: {
      "import.meta.env.REPO_ROOT": JSON.stringify(fileURLToPath(new URL("../", import.meta.url))),
    },
  },
  fonts: [
    {
      provider: fontProviders.local(),
      name: "Archivo",
      cssVariable: "--font-archivo",
      fallbacks: ["Helvetica Neue", "Arial", "sans-serif"],
      options: {
        variants: [
          {
            src: ["@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2"],
            weight: "100 900",
            stretch: "62% 125%",
            style: "normal",
            display: "swap",
          },
        ],
      },
    },
    {
      provider: fontProviders.local(),
      name: "Martian Mono",
      cssVariable: "--font-martian",
      fallbacks: ["SFMono-Regular", "Menlo", "monospace"],
      options: {
        variants: [
          {
            src: ["@fontsource-variable/martian-mono/files/martian-mono-latin-wdth-normal.woff2"],
            weight: "100 800",
            stretch: "75% 112.5%",
            style: "normal",
            display: "swap",
          },
        ],
      },
    },
  ],
});
