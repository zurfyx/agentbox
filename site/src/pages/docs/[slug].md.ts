// Every docs page as Markdown, at its address plus .md (/docs/usage.md; the README's is docs.md.ts): the file as it
// is in the repository, its links made to work from there (publishedMarkdown). For assistants,
// "View as Markdown" and llms.txt.
import type { APIRoute, GetStaticPaths } from "astro";
import { docsFiles, publishedMarkdown } from "../../repo-docs";

export const getStaticPaths = (() =>
  docsFiles().map((file) => ({
    params: { slug: file.replace(/^docs\/|\.md$/g, "") },
    props: { file },
  }))) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) =>
  new Response(publishedMarkdown((props as { file: string }).file), {
    headers: { "Content-Type": "text/markdown; charset=utf-8" },
  });
