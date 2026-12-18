// Links between the repository's Markdown files (docs/security.md#x, ../LICENSE) become site
// addresses, links to other files go to GitHub, and images come from the repository (resolveLink),
// so one source reads right on GitHub and on the site.
import { relative } from "node:path";
import { fileURLToPath } from "node:url";
import { resolveLink, root } from "./repo-docs";

interface Node {
  type: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: Node[];
}

const rootPath = fileURLToPath(root);

function visit(node: Node, file: string): void {
  if (node.type === "element" && node.tagName === "a" && typeof node.properties?.href === "string") {
    node.properties.href = resolveLink(node.properties.href, file);
  }
  // An image in the repository is served from it, as GitHub shows it.
  if (node.type === "element" && node.tagName === "img" && typeof node.properties?.src === "string") {
    node.properties.src = resolveLink(node.properties.src, file, { image: true });
  }
  for (const child of node.children ?? []) visit(child, file);
}

export function rewriteRepoLinks() {
  return (tree: Node, file: { path?: string }) => {
    if (!file.path) return;
    const from = relative(rootPath, file.path).split("\\").join("/");
    if (from.startsWith("..")) return;
    visit(tree, from);
  };
}
