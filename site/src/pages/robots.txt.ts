// /robots.txt: everything may be read; the sitemap lists the pages.
import type { APIRoute } from "astro";
import { SITE } from "../repo-docs";

export const GET: APIRoute = () =>
  new Response(`User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
