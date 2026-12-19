// `npm run docs:reference`: writes what is made from cli.json, the one home of Agentbox's
// command grammar: the command reference (docs/commands.md) and the grammar lines that open
// `agentbox --help` (usage() in libexec/host.sh). The help's prose after them is written by hand.
//
//   node scripts/cli-reference.mjs           write both
//   node scripts/cli-reference.mjs --check   write nothing; fail when a run would change a file
//
// The completions and every documented command are checked against cli.json by
// tests/cli-contract.test.mjs, not written here: their logic is hand-written shell.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { ROOT, commandGrammar, helpGrammar, isMain, launchGrammar, loadSpec, metaGrammar } from "./cli.mjs";

const GENERATED =
  "<!-- Made from cli.json by scripts/cli-reference.mjs. Edit cli.json, then run `npm run docs:reference`. -->";

const sentence = (text) => text.charAt(0).toUpperCase() + text.slice(1).replace(/\.?$/, ".");
const row = (cells) => `| ${cells.join(" | ")} |`;
const table = (head, rows) =>
  [row(head), row(head.map(() => "---")), ...rows.map(row)].join("\n");

/** docs/commands.md, from cli.json. */
export function renderReference(spec) {
  const commands = spec.commands.map((command) => {
    const flags =
      command.flags.length === 0
        ? "It takes no options."
        : table(
            ["Option", "Effect"],
            command.flags.map((flag) => [`\`${flag.name}\``, flag.details ?? sentence(flag.summary)]),
          );
    return [`### \`${commandGrammar(command)}\``, "", command.details ?? sentence(command.summary), "", flags].join(
      "\n",
    );
  });
  return [
    GENERATED,
    "",
    "# Command reference",
    "",
    "Every command and option `agentbox` accepts. [Usage and operations](usage.md)",
    "says when to use them, and `agentbox --help` prints the same grammar.",
    "",
    "```sh",
    helpGrammar(spec).replace(/^usage: /, "").replace(/^ {7}/gm, ""),
    "```",
    "",
    "## Launching an agent",
    "",
    `\`${launchGrammar(spec)}\``,
    "",
    "The selector chooses the agent. Everything after it is passed to the agent",
    "unchanged.",
    "",
    table(
      ["Selector", "Runs"],
      spec.selectors.map((selector) => [`\`${selector.name}\``, selector.details ?? sentence(selector.summary)]),
    ),
    "",
    "## Global options",
    "",
    "A global option comes before the selector, at most once, in either order. It",
    "does not apply to lifecycle commands.",
    "",
    table(
      ["Option", "Effect"],
      [...spec.options, spec.separator].map((option) => [
        `\`${option.name}\``,
        option.details ?? sentence(option.summary),
      ]),
    ),
    "",
    "## Lifecycle commands",
    "",
    commands.join("\n\n"),
    "",
    "## Help and version",
    "",
    `\`${metaGrammar(spec)}\``,
    "",
    "They print and exit, after any global options, without preparing or launching",
    "an agent.",
    "",
    table(
      ["Command", "Effect"],
      spec.meta.map((entry) => [`\`agentbox ${entry.name}\``, sentence(entry.summary)]),
    ),
    "",
  ].join("\n");
}

/** libexec/host.sh with the grammar lines of usage() made from cli.json, its prose kept. */
export function renderHost(spec, host) {
  const usage = /(usage\(\) \{\n {2}cat << 'EOF'\n)usage: [^\n]*\n(?: {7}agentbox[^\n]*\n)*/;
  if (!usage.test(host)) {
    throw new Error(
      "libexec/host.sh: usage() must open with `cat << 'EOF'` and a `usage: agentbox` line",
    );
  }
  return host.replace(usage, (_, opening) => `${opening}${helpGrammar(spec)}\n`);
}

export function outputs(root = ROOT) {
  const spec = loadSpec(root);
  const host = readFileSync(resolve(root, "libexec/host.sh"), "utf8");
  return {
    "docs/commands.md": renderReference(spec),
    "libexec/host.sh": renderHost(spec, host),
  };
}

/** The files a run would change: what cli.json makes, compared with what is committed. */
export function staleOutputs(root = ROOT) {
  return Object.entries(outputs(root))
    .filter(([file, content]) => {
      try {
        return readFileSync(resolve(root, file), "utf8") !== content;
      } catch {
        return true;
      }
    })
    .map(([file]) => file);
}

export const STALE_FIX = "run `npm run docs:reference` and commit what it writes";

if (isMain(import.meta.url)) {
  const root = ROOT;
  if (process.argv.includes("--check")) {
    const stale = staleOutputs(root);
    if (stale.length > 0) {
      console.error(`${stale.join(" and ")} ${stale.length > 1 ? "are" : "is"} not what cli.json makes: ${STALE_FIX}.`);
      process.exit(1);
    }
    console.log("Command reference: current with cli.json.");
  } else {
    for (const [file, content] of Object.entries(outputs(root))) writeFileSync(resolve(root, file), content);
    console.log("Command reference: written from cli.json.");
  }
}
