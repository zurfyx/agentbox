// Skills live in .agents/skills (the folder most tools read). Claude Code reads .claude/skills, so
// each skill is linked from there. This fails when a skill has no link, when a link points
// nowhere, and when a skill's front matter is not what the tools that load skills accept: a tool
// drops a skill with a bad name or description without a word, so the skill is never read.
import { existsSync, lstatSync, readFileSync, readdirSync, readlinkSync } from "node:fs";
import { join } from "node:path";
import { ROOT, isMain } from "./cli.mjs";

/** The problems with the skills under a repository's root; none when they are all right. */
export function skillProblems(root) {
  const source = join(root, ".agents/skills");
  const links = join(root, ".claude/skills");
  const problems = [];
  // A skill is a folder: a stray file beside them (a `.DS_Store`) is none.
  const skills = existsSync(source)
    ? readdirSync(source, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
    : [];
  for (const name of skills) {
    const link = join(links, name);
    const target = `../../.agents/skills/${name}`;
    if (!existsSync(link) || !lstatSync(link).isSymbolicLink() || readlinkSync(link) !== target) {
      problems.push(`.claude/skills/${name} should be a link to ${target}: ln -s ${target} .claude/skills/${name}`);
    }
    const file = `.agents/skills/${name}/SKILL.md`;
    if (!existsSync(join(root, file))) {
      problems.push(`${file} is missing: a skill is a folder with a SKILL.md`);
      continue;
    }
    const front = /^---\n([^]*?)\n---\n/.exec(readFileSync(join(root, file), "utf8").replaceAll("\r\n", "\n"));
    if (!front) {
      problems.push(`${file} has no front matter: open it with "---", name, description, "---"`);
      continue;
    }
    // One `key: value` per line, the value bare or in quotes: all a skill's front matter needs.
    // A folded or block value (`>`, `|`) is refused by name, rather than misread.
    const facts = {};
    for (const line of front[1].split("\n")) {
      const pair = /^([a-z]+):\s*(.*)$/.exec(line);
      if (!pair) continue;
      const value = pair[2].trim();
      facts[pair[1]] = /^(["']).*\1$/.test(value) ? value.slice(1, -1) : value;
    }
    if (/^[>|][-+]?$/.test(facts.description ?? "")) {
      problems.push(`${file}: write its description on the description line itself, not as a ${facts.description} block`);
      continue;
    }
    if (facts.name !== name) {
      problems.push(`${file}: its name is ${JSON.stringify(facts.name)}, and its folder is "${name}": a skill is named as its folder`);
    }
    if (name.length > 64 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name)) {
      problems.push(`${file}: a skill's name is lowercase letters, digits and single hyphens, 64 characters at most: rename the folder`);
    }
    const description = facts.description;
    if (typeof description !== "string" || description.trim() === "") {
      problems.push(`${file} has no description: say when to use the skill, starting "Use when"`);
    } else if (!description.startsWith("Use when")) {
      problems.push(`${file}: its description should start "Use when", so an agent knows when to read it`);
    } else if (description.length > 1024) {
      problems.push(`${file}: its description is ${description.length} characters, over the 1,024 a tool keeps: shorten it`);
    }
  }
  for (const name of existsSync(links) ? readdirSync(links) : []) {
    // A file the system leaves (`.DS_Store`) is not a skill's link.
    if (name.startsWith(".")) continue;
    if (!existsSync(join(source, name))) {
      problems.push(`.claude/skills/${name} links to a skill that is not in .agents/skills: remove it`);
    }
  }
  return { skills, problems };
}

if (isMain(import.meta.url)) {
  const { skills, problems } = skillProblems(ROOT);
  if (problems.length > 0) {
    console.error(problems.join("\n"));
    process.exit(1);
  }
  console.log(`Skills: ${skills.length} linked, each with a name and a description.`);
}
