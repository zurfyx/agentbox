// /llms.txt: what an assistant reads first. The site's pages, grouped as the sidebar is, each
// linked to its Markdown copy, with what it covers; all of it in one file at /llms-full.txt.
import type { APIRoute } from "astro";
import { SITE, descriptionOf, docsNav, read } from "../repo-docs";

export const GET: APIRoute = () => {
  const nav = docsNav();
  const text = [
    "# Agentbox",
    "",
    `> ${descriptionOf(read("README.md"))}`,
    "",
    `Each page below is published as Markdown. All of them are in one file at ${SITE}/llms-full.txt.`,
    "",
    ...nav.flatMap((group) => [
      `## ${group.label}`,
      "",
      ...group.pages.map((page) => `- [${page.label}](${SITE}${page.link}.md): ${page.about}`),
      "",
    ]),
  ].join("\n");
  return new Response(text, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
};
