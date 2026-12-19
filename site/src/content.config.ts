// The docs collection: README.md and every docs/*.md, read where they are in the repository
// (src/repo-docs.ts). An entry's id is its path from the repository's root, without ".md".
import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";

export const collections = {
  docs: defineCollection({
    loader: glob({ base: "..", pattern: ["README.md", "docs/*.md"], generateId: ({ entry }) => entry.replace(/\.md$/, "") }),
  }),
};
