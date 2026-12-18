// `npm run docs:check`: the quick checks of the docs' shape, for a docs edit: the command
// reference is current and every skill is linked. `npm test` runs the same checks, with the
// documented commands, the links and the ceilings; the prose rules are `npm run docs:lint`.
import { STALE_FIX, staleOutputs } from "./cli-reference.mjs";
import { ROOT } from "./cli.mjs";
import { skillProblems } from "./check-skills.mjs";

const problems = [];

for (const file of staleOutputs(ROOT)) problems.push(`${file} is not what cli.json makes: ${STALE_FIX}`);
problems.push(...skillProblems(ROOT).problems);

if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log("Docs: the command reference is current, and every skill is linked and named.");
