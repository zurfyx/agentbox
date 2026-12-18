// /llms-full.txt: every page of the sidebar in one file, in its order, each under a comment
// naming its address.
import type { APIRoute } from "astro";
import { SITE, docsNav, publishedMarkdown } from "../repo-docs";

export const GET: APIRoute = () => {
  const pages = docsNav().flatMap((group) => group.pages);
  const text = pages
    .map((page) => `<!-- ${SITE}${page.link} -->\n\n${publishedMarkdown(page.file).trim()}\n`)
    .join("\n");
  return new Response(text, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
};
