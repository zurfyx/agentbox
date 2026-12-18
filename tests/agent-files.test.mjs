// The files an agent loads whole, each with a ceiling. Such a file grows a sentence at a time,
// and each sentence is justified: the ceiling makes the growth a decision. What may be added, and
// what goes elsewhere, is in AGENTS.md ("What goes in this file").
//
// A size is in estimated tokens, the bytes of the file divided by four: the unit the limits of
// agent tools are stated in, near enough to compare with them.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { skillProblems } from "../scripts/check-skills.mjs";
import { ROOT, tempDir } from "./helpers.mjs";

const tokens = (text) => Math.ceil(Buffer.byteLength(text) / 4);
const over = (file, size, ceiling, elsewhere) =>
  `${file} is ${size}, over its ceiling of ${ceiling}: cut something, ${elsewhere}, or raise the ` +
  "ceiling in tests/agent-files.test.mjs and say why in the pull request";

test("AGENTS.md stays under its ceiling", () => {
  const ceiling = 1800;
  const size = tokens(readFileSync(resolve(ROOT, "AGENTS.md"), "utf8"));
  assert.ok(size <= ceiling, over("AGENTS.md", `${size} tokens`, `${ceiling} tokens`, "move it to a skill"));
});

test("CLAUDE.md is AGENTS.md", () => {
  assert.equal(readFileSync(resolve(ROOT, "CLAUDE.md"), "utf8"), readFileSync(resolve(ROOT, "AGENTS.md"), "utf8"));
});

test("every skill stays under the size a tool loads whole", () => {
  // The same two numbers for every skill: what the tools that load skills ask of one.
  const limit = { lines: 500, tokens: 5000 };
  for (const entry of readdirSync(resolve(ROOT, ".agents/skills"), { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const file = `.agents/skills/${entry.name}/SKILL.md`;
    const text = readFileSync(resolve(ROOT, file), "utf8");
    const beside = "move it to a file beside the skill";
    const lines = text.split("\n").length;
    assert.ok(lines <= limit.lines, over(file, `${lines} lines`, `${limit.lines} lines`, beside));
    assert.ok(tokens(text) <= limit.tokens, over(file, `${tokens(text)} tokens`, `${limit.tokens} tokens`, beside));
  }
});

test("every skill is linked for Claude Code and named as its folder", () => {
  assert.deepEqual(skillProblems(ROOT).problems, []);
});

test("the skill check names an unlinked or misnamed skill", (t) => {
  const root = tempDir(t);
  mkdirSync(resolve(root, ".agents/skills/some-skill"), { recursive: true });
  mkdirSync(resolve(root, ".claude/skills"), { recursive: true });
  writeFileSync(resolve(root, ".agents/skills/some-skill/SKILL.md"), "---\nname: other\ndescription: Use when testing.\n---\n");
  symlinkSync("../../.agents/skills/gone", resolve(root, ".claude/skills/gone"));
  const { problems } = skillProblems(root);
  assert.equal(problems.length, 3, problems.join("\n"));
  assert.match(problems.join("\n"), /should be a link/);
  assert.match(problems.join("\n"), /a skill is named as its folder/);
  assert.match(problems.join("\n"), /not in \.agents\/skills/);
});

test("the skill check reads quoted descriptions and names block ones", (t) => {
  const root = tempDir(t);
  mkdirSync(resolve(root, ".claude/skills"), { recursive: true });
  for (const [name, front] of [
    ["quoted", 'description: "Use when quoting."'],
    ["folded", "description: >\n  Use when folding."],
  ]) {
    mkdirSync(resolve(root, `.agents/skills/${name}`), { recursive: true });
    writeFileSync(resolve(root, `.agents/skills/${name}/SKILL.md`), `---\nname: ${name}\n${front}\n---\n`);
    symlinkSync(`../../.agents/skills/${name}`, resolve(root, `.claude/skills/${name}`));
  }
  const { problems } = skillProblems(root);
  assert.equal(problems.length, 1, problems.join("\n"));
  assert.match(problems[0], /folded\/SKILL\.md: write its description on the description line itself/);
});
