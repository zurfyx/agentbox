// Agentbox's command grammar, read from cli.json: its one home. scripts/cli-reference.mjs writes
// what is made from it, and tests/cli-contract.test.mjs holds the launcher, the completions and
// every documented command to it. Nothing here runs agentbox.
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(fileURLToPath(import.meta.url), "../..");

/** Whether the module at `url` is the script node was started with, by whatever path. */
export function isMain(url) {
  const started = process.argv[1];
  return Boolean(started) && existsSync(started) && realpathSync(started) === realpathSync(fileURLToPath(url));
}

/** cli.json, checked for the shape the renderers and the contract test rely on. */
export function loadSpec(root = ROOT) {
  const spec = JSON.parse(readFileSync(resolve(root, "cli.json"), "utf8"));
  const problems = [];
  const fail = () => {
    throw new Error(`cli.json is not valid:\n${problems.join("\n")}`);
  };
  const named = (entry, where) => {
    if (typeof entry !== "object" || entry === null) return problems.push(`${where}: not an object`);
    if (typeof entry.name !== "string" || entry.name === "") problems.push(`${where}: no name`);
    if (typeof entry.summary !== "string" || entry.summary === "") problems.push(`${where} ${entry.name}: no summary`);
  };
  // Each shape is checked before anything reads inside it, so a broken file is listed, not thrown.
  for (const key of ["selectors", "options", "commands", "meta"]) {
    if (!Array.isArray(spec[key])) problems.push(`"${key}" is not a list`);
  }
  if (problems.length > 0) fail();
  spec.selectors.forEach((entry) => named(entry, "selector"));
  spec.options.forEach((entry) => named(entry, "option"));
  spec.meta.forEach((entry) => named(entry, "meta-action"));
  named(spec.separator, "separator");
  for (const command of spec.commands) {
    named(command, "command");
    if (!Array.isArray(command?.flags)) {
      problems.push(`command ${command?.name}: "flags" is not a list`);
      continue;
    }
    command.flags.forEach((flag) => named(flag, `flag of ${command.name}`));
    for (const flag of command.flags) {
      if ("required" in Object(flag) && typeof flag.required !== "boolean") {
        problems.push(`flag ${flag.name} of ${command.name}: "required" is true or false`);
      }
    }
    const flagNames = command.flags.map((flag) => flag?.name);
    const repeated = flagNames.filter((name, index) => flagNames.indexOf(name) !== index);
    if (repeated.length > 0) problems.push(`command ${command.name} lists ${repeated.join(", ")} twice`);
  }
  if (problems.length > 0) fail();
  const words = [...spec.selectors, ...spec.options, ...spec.commands, ...spec.meta, spec.separator].map(
    (entry) => entry.name,
  );
  const twice = words.filter((word, index) => words.indexOf(word) !== index);
  if (twice.length > 0) problems.push(`cli.json names ${twice.join(", ")} more than once`);
  // The completions show a flag's summary wherever it is offered, so a shared flag has one.
  const flagSummaries = new Map();
  for (const command of spec.commands) {
    for (const flag of command.flags) {
      if (words.includes(flag.name)) problems.push(`flag ${flag.name} of ${command.name} shares a name with a word of the root`);
      const earlier = flagSummaries.get(flag.name);
      if (earlier !== undefined && earlier !== flag.summary) {
        problems.push(`flag ${flag.name} has two summaries; a flag several commands share has one`);
      }
      flagSummaries.set(flag.name, flag.summary);
    }
  }
  if (problems.length > 0) fail();
  return spec;
}

/** The launch line: global options, a selector, the separator and the agent's arguments. */
export function launchGrammar(spec) {
  const options = spec.options.map((option) => `[${option.name}]`).join(" ");
  const selectors = spec.selectors.map((selector) => selector.name).join("|");
  return `agentbox ${options} [${selectors}] [${spec.separator.name}] [ARG ...]`;
}

/** A lifecycle command's line: a required flag bare, an optional one in brackets. */
export function commandGrammar(command) {
  const flags = command.flags.map((flag) => (flag.required ? flag.name : `[${flag.name}]`));
  return ["agentbox", command.name, ...flags].join(" ");
}

export function metaGrammar(spec) {
  return `agentbox ${spec.meta.map((entry) => entry.name).join(" | ")}`;
}

/** Every line of the grammar, in the order `agentbox --help` prints them. */
export function grammarLines(spec) {
  return [launchGrammar(spec), ...spec.commands.map(commandGrammar), metaGrammar(spec)];
}

/** The grammar as `agentbox --help` opens: `usage: ` on the first line, aligned after it. */
export function helpGrammar(spec) {
  return grammarLines(spec)
    .map((line, index) => (index === 0 ? `usage: ${line}` : `       ${line}`))
    .join("\n");
}

/**
 * A shell line read closely enough for documentation: the simple commands it runs, each as its
 * words. `|`, `||`, `&&`, `;`, `&`, `(`, `)`, `$(` and backticks end a command, attached to a
 * word or not. A redirection (`>`, `>>`, `<`, `2>`, `&>`, `2>&1`…) and its target are not words.
 * A quoted word stays whole, with its quotes; `<name>` is a placeholder word; an unquoted `#`
 * starting a word ends the line.
 */
export function commands(line) {
  const found = [[]];
  let word = "";
  let quote = null;
  let target = false;
  const endWord = () => {
    if (word !== "") {
      if (target) target = false;
      else found.at(-1).push(word);
    }
    word = "";
  };
  const endCommand = () => {
    endWord();
    target = false;
    found.push([]);
  };
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    const next = line[index + 1] ?? "";
    if (quote) {
      if (char === "\\" && quote === '"' && next !== "") {
        word += char + next;
        index += 1;
        continue;
      }
      word += char;
      if (char === quote) quote = null;
    } else if (char === '"' || char === "'") {
      quote = char;
      word += char;
    } else if (char === "\\" && next !== "") {
      word += next;
      index += 1;
    } else if (/\s/.test(char)) {
      endWord();
    } else if (char === "#" && word === "") {
      break;
    } else if (char === "<" && word === "" && /^<[\w-]+>/.test(line.slice(index))) {
      const placeholder = /^<[\w-]+>/.exec(line.slice(index))[0];
      word = placeholder;
      index += placeholder.length - 1;
    } else if (char === ">" || char === "<" || (char === "&" && next === ">")) {
      // A file descriptor number (`2>`) belongs to the redirection, as do `&` and a number after.
      if (!/^\d*$/.test(word)) endWord();
      word = "";
      while (/[<>&]/.test(line[index + 1] ?? "")) index += 1;
      if (line[index] === "&" || /[<>]/.test(line[index])) {
        const fd = /^\d+|^-/.exec(line.slice(index + 1));
        if (line[index] === "&" && fd) {
          index += fd[0].length;
          continue;
        }
      }
      target = true;
    } else if (char === "$" && next === "(") {
      endCommand();
      index += 1;
    } else if (/[|;&()`]/.test(char)) {
      endCommand();
      while (/[|&;]/.test(line[index + 1] ?? "")) index += 1;
    } else {
      word += char;
    }
  }
  endWord();
  return found.filter((words) => words.length > 0);
}

const placeholder = (word) => word === "..." || word === "…" || /^<[^>]+>$/.test(word);

/** Why one simple command starting with `agentbox` is not one the launcher accepts, or null. */
function checkWords(spec, all, reference) {
  const shown = all.join(" ");
  if (all.some((word) => word.startsWith("["))) {
    return `"${shown}" is written as grammar but is not a line of it (${grammarLines(spec).join("; ")})`;
  }
  const rest = all.slice(1);
  const options = new Set(spec.options.map((option) => option.name));
  const seen = new Set();
  while (rest.length > 0 && options.has(rest[0])) {
    if (seen.has(rest[0])) return `"${shown}" gives ${rest[0]} twice; the launcher refuses it`;
    seen.add(rest.shift());
  }
  if (rest.length === 0) return null;
  const [first, ...after] = rest;
  if (placeholder(first) || /^["']/.test(first) || first === spec.separator.name) return null;
  if (spec.selectors.some((selector) => selector.name === first)) return null;
  if (spec.meta.some((entry) => entry.name === first)) {
    return after.length === 0 ? null : `"${shown}": ${first} takes nothing after it`;
  }
  const lifecycle = spec.commands.find((entry) => entry.name === first);
  if (lifecycle) {
    if (seen.size > 0) return `"${shown}": global options do not apply to ${first}`;
    const flags = new Set(lifecycle.flags.map((flag) => flag.name));
    const given = new Set();
    for (const word of after) {
      if (placeholder(word)) continue;
      if (!flags.has(word)) {
        return `"${shown}": ${first} has no ${word} (it takes ${[...flags].join(", ") || "nothing"})`;
      }
      if (given.has(word)) return `"${shown}" gives ${word} twice`;
      given.add(word);
    }
    const named = reference && after.length === 0;
    const missing = lifecycle.flags.filter((flag) => flag.required && !given.has(flag.name));
    if (missing.length > 0 && !named && !after.some(placeholder)) {
      return `"${shown}": ${first} requires ${missing.map((flag) => flag.name).join(", ")}`;
    }
    return null;
  }
  // An unknown leading flag starts the default Claude payload, as documented.
  if (first.startsWith("-")) return null;
  return (
    `"${shown}": ${first} is not an Agentbox command, selector or option. ` +
    `If it is meant for Claude, quote it or write ${spec.separator.name} before it`
  );
}

/**
 * Why a documented shell line runs an `agentbox` command the launcher refuses, or null. Every
 * command of the line that runs `agentbox` is checked, after any `NAME=value` before it; a line
 * that is one of the grammar's own is accepted whole. `reference` marks a mention in prose, where
 * `agentbox rollback` alone names the command: its required flags may be left out there, and
 * only there.
 */
export function checkCommand(spec, line, { reference = false } = {}) {
  const text = line.trim().replace(/\s+/g, " ");
  if (grammarLines(spec).includes(text)) return null;
  for (const words of commands(text)) {
    // What runs the command after it: an assignment, `sudo`, `time`, `exec`, `!`, a keyword.
    const prefix = /^(?:[A-Za-z_][A-Za-z0-9_]*=.*|sudo|time|exec|command|!|if|then|elif|else|do|while|until)$/;
    const start = words.findIndex((word) => !prefix.test(word));
    if (words[start] !== "agentbox") continue;
    const problem = checkWords(spec, words.slice(start), reference);
    if (problem) return problem;
  }
  return null;
}

const SHELL = new Set(["sh", "bash", "zsh", "fish", "shell"]);
const decode = (text) =>
  text.replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&quot;", '"').replaceAll("&amp;", "&");

/**
 * The shell lines a page shows that run `agentbox`.
 * - Markdown: each command of a `sh`, `bash`, `zsh`, `fish` or `shell` fence (a line ending in
 *   `\` goes on), and each `$ ` line of any other fence; output lines are not commands. Inline
 *   code is a `reference`: it may name a command without running it.
 * - Astro: a string that starts with `agentbox` is a command; `<code>` text is a reference.
 *   An expression (`{…}`) is not read: it is not known until the page is built.
 */
export function documentedCommands(path, source) {
  const found = [];
  const add = (text, line, reference) => {
    if (/(?:^|[\s|;&(`])agentbox(?:\s|$|[|;&)`])/.test(text)) {
      found.push({ path, line, command: text.replace(/\s+/g, " ").trim(), reference });
    }
  };
  if (path.endsWith(".md")) {
    // A fence closes on a line of its own character, at least as long as the one that opened it.
    let fence = null;
    let pending = null;
    const prose = [];
    source.split("\n").forEach((text, index) => {
      const marker = /^\s*(`{3,}|~{3,})\s*([\w-]*)/.exec(text);
      if (marker && fence === null) {
        fence = { marker: marker[1], shell: SHELL.has(marker[2]) };
        prose.push("");
        return;
      }
      if (fence && marker && marker[1][0] === fence.marker[0] && marker[1].length >= fence.marker.length && text.trim() === marker[1]) {
        // A line left continued at the end of a fence is checked as it stands.
        if (pending) add(pending.text, pending.line, false);
        pending = null;
        fence = null;
        prose.push("");
        return;
      }
      if (fence === null) {
        prose.push(text);
        return;
      }
      prose.push("");
      const prompt = /^\s*\$\s+(.*)$/.exec(text);
      // A continued line may carry the shell's second prompt, `> `.
      const continued = pending ? text.replace(/^\s*>\s+/, "") : null;
      const line = continued ?? (prompt ? prompt[1] : fence.shell ? text : undefined);
      if (line === undefined) return;
      const joined = pending ? `${pending.text} ${line.trim()}` : line;
      const start = pending ? pending.line : index + 1;
      if (/\\$/.test(joined)) pending = { text: joined.slice(0, -1), line: start };
      else {
        pending = null;
        add(joined, start, false);
      }
    });
    const text = prose.join("\n");
    for (const match of text.matchAll(/(`+)(agentbox(?:\s[^`]*)?)\1/g)) {
      add(match[2], text.slice(0, match.index).split("\n").length, true);
    }
  } else {
    const lineOf = (index) => source.slice(0, index).split("\n").length;
    // A string in a comment (`// …`, `<!-- … -->`, `/* … */`) mentions a command; it does not run it.
    const commented = (index) => {
      const before = source.slice(0, index);
      const lineStart = before.lastIndexOf("\n") + 1;
      return (
        before.slice(lineStart).includes("//") ||
        before.lastIndexOf("<!--") > before.lastIndexOf("-->") ||
        before.lastIndexOf("/*") > before.lastIndexOf("*/")
      );
    };
    for (const match of source.matchAll(/(["'`])(agentbox(?:\s[^"'`{}]*)?)\1/g)) {
      add(match[2], lineOf(match.index), commented(match.index));
    }
    for (const match of source.matchAll(/<code>(agentbox(?:\s[^<{}]*)?)<\/code>/g)) {
      add(decode(match[1]), lineOf(match.index), true);
    }
  }
  return found;
}
