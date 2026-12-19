// The README as Markdown, at /docs.md: the Introduction's copy (docs/[slug].md.ts has the others).
import type { APIRoute } from "astro";
import { publishedMarkdown } from "../repo-docs";

export const GET: APIRoute = () =>
  new Response(publishedMarkdown("README.md"), { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
