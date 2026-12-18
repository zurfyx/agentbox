---
name: review-docs
description: Use when reviewing Agentbox documentation for structure, voice and accuracy, before calling a docs change done.
---

# Review docs

Run the review in a fresh agent, one that did not write the pages. It reads
`docs-voice`, reviews the given files (or the Markdown files and site copy
changed on this branch when none are given), and returns only the problems. It
does not rewrite anything, and it does not list what passed.

## What to look for, in this order

1. Accuracy. A claim the code does not back: a mount, a credential, a flag, an
   exit code, a path. Check it in `libexec/host.sh`, `libexec/state.py` or
   `runtime/` before reporting it as right.
2. Authority. A sentence that makes Agentbox sound like more of a boundary
   than `docs/security.md` says it is.
3. Two homes. A fact this change states that another page already states, or
   a table of commands outside `docs/commands.md`. Name both places.
4. Wrong page. Content for a different reader from the page it is on (see
   `docs-voice`, "Who reads what").
5. Weight. A page that opens with a corner case where it should lead with
   what happens every day.
6. Words and sentences. A second word for a thing that has a name; an
   exception folded into its rule; history told on a page ("previously",
   "no longer").

## What a tool already checks

Run `npm run docs:check` and `npm run docs:lint`, and include what they report
for the files under review.

- `docs:check`: `docs/commands.md` and the help's grammar are what `cli.json`
  makes; every skill is linked and named; `AGENTS.md` and every skill are under
  their ceilings.
- `npm test` (`tests/cli-contract.test.mjs`): every `agentbox …` command in the
  docs and the site is one the launcher accepts; the completions and the
  launcher match `cli.json`. `tests/static.test.mjs`: relative links and their
  headings resolve.
- `docs:lint`: sentences over 40 words, em dashes, bold lead-ins, table cells
  over 25 words; and, as warnings, the words to avoid and the amendment words.

## Output

A checklist, most serious first. Each item gives the file, the line, the rule
it breaks and a one-line fix. If nothing is wrong, say so in one line.
