// The command grammar has one home, cli.json. This holds everything else that states it to that
// home: what is made from it (scripts/cli-reference.mjs), the launcher's dispatch and usage
// errors, the Bash, zsh and fish completions, and every `agentbox …` command the docs and the
// site show. A command, flag or selector added in one place and not the others fails here.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { checkCommand, documentedCommands, grammarLines, helpGrammar, loadSpec } from "../scripts/cli.mjs";
import { outputs } from "../scripts/cli-reference.mjs";
import { ROOT, expectExit, run, tempDir } from "./helpers.mjs";

const spec = loadSpec();
const read = (path) => readFileSync(resolve(ROOT, path), "utf8");
const CLI = resolve(ROOT, "bin/agentbox");
const names = (entries) => entries.map((entry) => entry.name);
const sorted = (list) => [...list].sort();
const capitalized = (text) => text.charAt(0).toUpperCase() + text.slice(1);

const selectors = names(spec.selectors);
const options = names(spec.options);
const lifecycle = names(spec.commands);
const meta = names(spec.meta);
const separator = spec.separator.name;
const flagsOf = (name) => spec.commands.find((command) => command.name === name).flags;
/** Every word with a completion text, and that text. */
const summaries = new Map(
  [...spec.selectors, ...spec.options, ...spec.commands, ...spec.meta, spec.separator].map((entry) => [
    entry.name,
    entry.summary,
  ]),
);
for (const command of spec.commands) for (const flag of command.flags) summaries.set(flag.name, flag.summary);

test("what cli.json makes is committed as it makes it", () => {
  for (const [file, content] of Object.entries(outputs())) {
    assert.equal(
      read(file),
      content,
      `${file} is not what cli.json makes: run \`npm run docs:reference\` and commit what it writes`,
    );
  }
});

test("agentbox --help opens with the grammar of cli.json", () => {
  const help = run(CLI, ["--help"]);
  expectExit(help, 0, "agentbox --help");
  assert.ok(
    help.stdout.startsWith(`${helpGrammar(spec)}\n\n`),
    "the help's grammar lines are made from cli.json: run `npm run docs:reference`",
  );
});

test("the launcher dispatches exactly the lifecycle commands of cli.json", () => {
  const host = read("libexec/host.sh");
  const main = host.slice(host.indexOf("\nmain() {"));
  // The arms that list the lifecycle commands: the two that refuse global options, and dispatch.
  const lists = [...main.matchAll(/^\s+((?:[a-z]+ \| )+[a-z]+)\)$/gm)].map((match) => match[1].split(" | "));
  const lifecycleLists = lists.filter((list) => list.includes("setup"));
  assert.equal(lifecycleLists.length, 2, "main() refuses global options before lifecycle commands, twice");
  for (const list of lifecycleLists) {
    assert.deepEqual(sorted(list), sorted(lifecycle), "a lifecycle command differs from cli.json");
  }
  const dispatched = [...main.matchAll(/^ {4}([a-z]+)\)$/gm)].map((match) => match[1]);
  assert.deepEqual(sorted(dispatched), sorted(lifecycle), "main()'s dispatch differs from cli.json");
  const selectorArm = lists.find((list) => list.includes("claude"));
  assert.deepEqual(sorted(selectorArm), sorted(selectors), "main()'s selectors differ from cli.json");
  // Help and version: the arm that prints help, and the one that prints the version.
  const metaArms = [...main.matchAll(/^ {4}((?:-{0,2}[a-z]+ \| )*-{0,2}[a-z]+)\)$/gm)]
    .map((match) => match[1].split(" | "))
    .filter((list) => list.some((word) => word.startsWith("-")));
  assert.deepEqual(sorted(metaArms.flat()), sorted(meta), "main()'s help and version arms differ from cli.json");
});

test("each lifecycle command refuses an unknown flag with its line of the grammar", (t) => {
  const home = resolve(tempDir(t), "must-not-exist");
  for (const command of spec.commands) {
    const result = run(CLI, [command.name, "--not-a-flag"], {
      env: { AGENTBOX_TEST_MODE: "1", AGENTBOX_HOME: home },
    });
    expectExit(result, 64, `agentbox ${command.name} --not-a-flag`);
    const line = grammarLines(spec).find((entry) => entry.startsWith(`agentbox ${command.name}`));
    assert.equal(result.stderr, `usage: ${line}\n`, `agentbox ${command.name}'s usage error`);
  }
});

test("Bash completion offers what cli.json declares", () => {
  const complete = (...words) => {
    const script = [
      'source "$1"',
      "shift",
      'COMP_WORDS=(agentbox "$@")',
      "COMP_CWORD=$((${#COMP_WORDS[@]} - 1))",
      "_agentbox_complete",
      '((${#COMPREPLY[@]} == 0)) || printf \'%s\\n\' "${COMPREPLY[@]}"',
    ].join("\n");
    const result = run("bash", ["-c", script, "agentbox-contract", resolve(ROOT, "completions/agentbox.bash"), ...words]);
    expectExit(result, 0, `Bash completion for ${JSON.stringify(words)}`);
    return result.stdout.split("\n").filter(Boolean);
  };
  assert.deepEqual(sorted(complete("")), sorted([...selectors, ...options, ...lifecycle, ...meta]));
  for (const option of options) {
    const others = options.filter((other) => other !== option);
    assert.deepEqual(sorted(complete(option, "")), sorted([...selectors, ...others, separator, ...meta]));
  }
  for (const command of lifecycle) {
    assert.deepEqual(sorted(complete(command, "")), sorted(names(flagsOf(command))), `after ${command}`);
  }
});

test("zsh completion offers what cli.json declares, with its texts", (t) => {
  const source = read("completions/_agentbox");
  // Every 'word:text' entry is a word of cli.json, with its summary.
  const entries = [...source.matchAll(/^\s+(?:[a-z_]+=\()?'([^':]+):([^']*)'\)?$/gm)];
  assert.ok(entries.length > 0, "no 'word:text' entries found in completions/_agentbox");
  for (const [, word, text] of entries) {
    assert.ok(summaries.has(word), `completions/_agentbox offers ${word}, which cli.json does not declare`);
    assert.equal(text, summaries.get(word), `completions/_agentbox: the text for ${word}`);
  }
  const array = (name) =>
    [...(new RegExp(`^  ${name}=\\(([^]*?)\\)$`, "m").exec(source)?.[1] ?? "").matchAll(/'([^':]+):/g)].map(
      (match) => match[1],
    );
  assert.deepEqual(sorted(array("root")), sorted([...selectors, ...options, ...lifecycle, ...meta]), "root");
  assert.deepEqual(sorted(array("after_both")), sorted([...selectors, separator, ...meta]), "after_both");

  const zsh = run("/bin/sh", ["-c", "command -v zsh"]).stdout.trim();
  if (!zsh) return t.skip("zsh is unavailable; the static checks above still ran");
  const complete = (...words) => {
    const script = [
      "completion=$1",
      "shift",
      'words=(agentbox "$@")',
      "CURRENT=${#words[@]}",
      'function _describe { local name=${argv[-1]}; print -l -- "${(@P)name}"; }',
      'function _files { print "FILES"; }',
      'source "$completion"',
    ].join("\n");
    const result = run(zsh, ["-c", script, "agentbox-contract", resolve(ROOT, "completions/_agentbox"), ...words]);
    expectExit(result, 0, `zsh completion for ${JSON.stringify(words)}`);
    return result.stdout.split("\n").filter(Boolean).map((entry) => entry.split(":", 1)[0]);
  };
  for (const command of lifecycle) {
    const offered = complete(command, "").filter((word) => word !== "FILES");
    assert.deepEqual(sorted(offered), sorted(names(flagsOf(command))), `zsh after ${command}`);
  }
});

test("fish completion offers what cli.json declares, with its texts", (t) => {
  const source = read("completions/agentbox.fish");
  const lines = source.split("\n").filter((line) => /^complete -c agentbox .* -d '/.test(line));
  const offered = new Set();
  for (const full of lines) {
    // The condition (-n '…') may name flags too: only what follows it is offered.
    const line = full.replace(/ -n '[^']*'/, "");
    const word =
      /-a (\S+)/.exec(line)?.[1].replaceAll("\\", "") ??
      (/-l (\S+)/.exec(line) ? `--${/-l (\S+)/.exec(line)[1]}` : `-${/-s (\S+)/.exec(line)?.[1]}`);
    const text = /-d '([^']*)'/.exec(line)[1];
    assert.ok(summaries.has(word), `completions/agentbox.fish offers ${word}, which cli.json does not declare`);
    assert.equal(text, capitalized(summaries.get(word)), `completions/agentbox.fish: the text for ${word}`);
    offered.add(word);
  }
  const declared = [...selectors, ...options, ...lifecycle, ...meta, separator];
  for (const command of spec.commands) declared.push(...names(command.flags));
  assert.deepEqual(sorted(offered), sorted(new Set(declared)), "fish offers every word of cli.json");

  const fish = run("/bin/sh", ["-c", "command -v fish"]).stdout.trim();
  if (!fish) return t.skip("fish is unavailable; the static checks above still ran");
  for (const command of lifecycle) {
    const result = run(fish, ["-c", "source $argv[1]; complete -C $argv[2]", resolve(ROOT, "completions/agentbox.fish"), `agentbox ${command} --`]);
    expectExit(result, 0, `fish completion after ${command}`);
    const words = result.stdout.split("\n").filter(Boolean).map((entry) => entry.split("\t", 1)[0]);
    assert.deepEqual(sorted(words), sorted(names(flagsOf(command))), `fish after ${command}`);
  }
});

/** The pages a reader sees: tracked Markdown, and the site's own pages and components. */
function pages() {
  return execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "*.md", "site/src/**/*.astro"], {
    cwd: ROOT,
    encoding: "utf8",
  })
    .split("\n")
    .filter(Boolean)
    .filter((path) => !path.startsWith(".agents/"));
}

test("every agentbox command the docs and the site show is one the launcher accepts", () => {
  const problems = [];
  let count = 0;
  for (const path of pages()) {
    for (const { line, command, reference } of documentedCommands(path, read(path))) {
      count += 1;
      const problem = checkCommand(spec, command, { reference });
      if (problem) problems.push(`${path}:${line}: ${problem}`);
    }
  }
  assert.ok(count > 20, `only ${count} documented commands were found: is the scan reading the pages?`);
  assert.deepEqual(problems, []);
});

test("the documented-command check refuses what the launcher refuses", () => {
  for (const [command, accepted] of [
    ["agentbox", true],
    ["agentbox --resume", true],
    ['agentbox "fix the test"', true],
    ["agentbox -- setup", true],
    ["agentbox --workspace-only codex --workspace-only", true],
    ["agentbox rollback --accept-vendor-state-risk", true],
    ["agentbox info [--json]", true],
    ["agentbox upgrade", false],
    ["agentbox setup --json", false],
    ["agentbox --no-update setup", false],
    ["agentbox --workspace-only --workspace-only", false],
    ["agentbox --help extra", false],
    ["agentbox info [--verbose]", false],
    ["agentbox rollback", false],
    ["agentbox doctor --json | jq .status", true],
    ["agentbox info --json > info.json", true],
    ["agentbox help | -h | --help | --version", true],
    ["agentbox doctor --json | jq '.checks[]'", true],
    ["agentbox doctor --json 2>/dev/null", true],
    ["agentbox info --json >info.json", true],
    ["agentbox doctor --json|jq .", true],
    ["agentbox doctor --json &> out", true],
    ["agentbox info;", true],
    ["agentbox setup && agentbox upgrade", false],
    ["brew install agentbox && agentbox setup --json", false],
    ["FOO=1 agentbox rollback", false],
    ["agentbox doctor | info", true],
    ["agentbox 2>/dev/null upgrade", false],
    ["agentbox doctor --json >out.json --bad", false],
    ["(agentbox upgrade)", false],
    ["if agentbox upgrade; then true; fi", false],
    ["sudo agentbox upgrade", false],
    ["agentbox doctor --json&>out", true],
    ["agentbox info 2>&1 | jq .", true],
    ['agentbox -- "fix #12" && agentbox upgrade', false],
    ["agentbox setup <flags>", true],
  ]) {
    assert.equal(checkCommand(spec, command) === null, accepted, command);
  }
  // In prose, a lifecycle command may be named without its required flag, and only named.
  assert.equal(checkCommand(spec, "agentbox rollback", { reference: true }), null);
  assert.notEqual(checkCommand(spec, "agentbox rollback --json", { reference: true }), null);
});

test("the documented-command scan reads commands, not output or prose", () => {
  const markdown = [
    "````md",
    "```sh",
    "agentbox upgrade",
    "```",
    "````",
    "",
    "```sh",
    "agentbox rollback \\",
    "  --accept-vendor-state-risk",
    "```",
    "",
    "```console",
    "$ agentbox --version",
    "agentbox 0.4.0",
    "$ agentbox setup \\",
    "> --reset-selector",
    "```",
    "",
    "```sh",
    "$ agentbox update",
    "agentbox info \\",
    "```",
    "",
    "`agentbox info` and `agentbox rollback`",
    "",
  ].join("\n");
  assert.deepEqual(
    documentedCommands("page.md", markdown).map(({ command, reference }) => [command, reference]),
    [
      ["agentbox rollback --accept-vendor-state-risk", false],
      ["agentbox --version", false],
      ["agentbox setup --reset-selector", false],
      ["agentbox update", false],
      ["agentbox info", false],
      ["agentbox info", true],
      ["agentbox rollback", true],
    ],
  );
  const astro = [
    '<p>agentbox is a launcher</p><title>agentbox docs</title>',
    '<code>agentbox doctor &amp;&amp; agentbox info</code>',
    '{ command: "agentbox codex login --device-auth" }',
    "// `agentbox rollback` reselects the previous release",
  ].join("\n");
  assert.deepEqual(
    documentedCommands("page.astro", astro).map(({ command, reference }) => [command, reference]),
    [
      ["agentbox codex login --device-auth", false],
      ["agentbox rollback", true],
      ["agentbox doctor && agentbox info", true],
    ],
  );
});

test("a stale reference fails `npm run docs:reference -- --check` and names the fix", (t) => {
  const copy = tempDir(t);
  for (const file of ["cli.json", "libexec/host.sh", "docs/commands.md", "scripts/cli.mjs", "scripts/cli-reference.mjs"]) {
    mkdirSync(resolve(copy, file, ".."), { recursive: true });
    writeFileSync(resolve(copy, file), read(file));
  }
  const check = () => run(process.execPath, [resolve(copy, "scripts/cli-reference.mjs"), "--check"]);
  expectExit(check(), 0, "a current copy passes --check");
  const changed = JSON.parse(read("cli.json"));
  changed.commands[0].details = "Changed.";
  writeFileSync(resolve(copy, "cli.json"), JSON.stringify(changed));
  const stale = check();
  expectExit(stale, 1, "a stale copy fails --check");
  assert.match(stale.stderr, /docs\/commands\.md is not what cli\.json makes: run `npm run docs:reference`/);
  assert.equal(read("docs/commands.md"), readFileSync(resolve(copy, "docs/commands.md"), "utf8"), "--check writes nothing");
});

test("a malformed cli.json is listed, not thrown as a TypeError", (t) => {
  const copy = tempDir(t);
  const broken = JSON.parse(read("cli.json"));
  delete broken.separator;
  broken.commands[0].flags = { "--reset-selector": true };
  broken.commands[2].flags[0].required = "yes";
  writeFileSync(resolve(copy, "cli.json"), JSON.stringify(broken));
  assert.throws(() => loadSpec(copy), (error) => {
    assert.match(error.message, /^cli\.json is not valid:/);
    assert.match(error.message, /separator: not an object/);
    assert.match(error.message, /command setup: "flags" is not a list/);
    assert.match(error.message, /"required" is true or false/);
    return true;
  });
});
