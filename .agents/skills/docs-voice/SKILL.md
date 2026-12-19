---
name: docs-voice
description: Use when writing or editing any Agentbox documentation (README.md, docs/, the site's copy). Voice, sentence, formatting and one-home-per-fact rules for every page.
---

# Agentbox docs: voice and style

These rules apply to `README.md`, every page in `docs/` and the copy in
`site/src/`. `npm run docs:lint` checks what a tool can check, and
`npm run check` holds every `agentbox …` command a page shows to `cli.json`.
The rest needs a reader, which is what `review-docs` is for.

The rules are run by Vale (`.vale.ini`, `.vale/styles/Agentbox`), a program
that `npm ci` does not install: run `npm run docs:setup` once. Errors fail CI:
a sentence over 40 words, an em dash, a list item that opens with a bold
lead-in, and a table cell over 25 words. Warnings: the words to avoid, and the
amendment words.

To quote a bad example on purpose, switch its rule off around it, with
`<!-- vale Agentbox.EmDash = NO -->` before and the same comment with `YES`
after.

## Who reads what

- `README.md` is for someone deciding to install Agentbox: what it is, what it
  needs, how to install it and start an agent. Its getting-started section
  never makes `setup` or `doctor` a prerequisite.
- `docs/usage.md` says when and how to use each command, and what happens.
- `docs/commands.md` is the command reference. It is made from `cli.json` and
  never edited by hand (`changing-the-cli`).
- `docs/security.md` is the one home of what a session can and cannot reach.
- `docs/development.md` and `docs/release.md` are for people changing Agentbox.
- Every page is also published at agentbox.rovira.sh/docs. The README's
  "Documentation" section is its sidebar: a new page in `docs/` needs a row
  there, or the site build fails. Link pages to each other with relative links
  (`security.md#credentials`); the site turns them into its own addresses.

## Sentences

- One idea per sentence. Aim for under 25 words. Over 40 is an error.
- State the rule, then the exception, in its own sentence. Never fold the
  exception into the rule with parentheses or a dash.
- Say what a thing does before naming it. Define a term once, where it first
  matters.
- Address the reader as "you" and prefer the active voice ("Agentbox mounts",
  "you run").
- State an authority exactly. A mode that reduces what a session can reach
  says what it still can reach. Never call Agentbox a sandbox or a security
  boundary for hostile code: `docs/security.md` says what it is.

## Words

- Avoid "simple", "easy", "just", "obviously" and time estimates.
- `Agentbox` is the product, `agentbox` the command. Claude Code, Codex and
  Docker Desktop are written as their makers write them.
- Use one word for one thing across pages: a *selector* chooses the agent
  (`claude`, `codex`…), a *lifecycle command* manages releases (`setup`,
  `update`…), a *global option* comes before the selector. `cli.json` holds
  these names.

## Formatting

- `Inline code` for anything a reader types or reads in a terminal: commands,
  flags, paths, environment variables.
- No bold for emphasis in prose, and no bold lead-in on a list item.
- No em dashes. Use a full stop, a comma or a colon.
- A table cell holds 25 words at most. When a cell needs more, use a list or a
  section.
- A line of prose wraps at 80 columns.

## Commands in pages

- Every `agentbox …` command in a fenced block or in inline code is checked
  against `cli.json` by `tests/cli-contract.test.mjs`: a command, a flag or a
  global option the launcher refuses fails `npm run check`.
- A line of grammar (with `[…]` or `a | b`) must be a line `agentbox --help`
  prints. Copy it from `docs/commands.md`.
- An argument meant for the agent is quoted, or written after `--`, so it reads
  as the agent's and not as an Agentbox command.
- A code block shows a command as it runs, with its required flags. In prose,
  inline code may name a lifecycle command alone (`agentbox rollback`). A pipe
  or a redirection ends the command that is checked.

## One home per fact

- Each fact is stated on one page. Every other page links to it. Before
  writing a rule, search for where it already lives.
- What each command and option does lives in `cli.json`, and so in
  `docs/commands.md`. Other pages link there instead of repeating a table of
  commands.
- What a session can reach lives in `docs/security.md`.

## Rewritten, never amended

- When behaviour changes, rewrite the page so it reads as if written today. No
  "previously", "no longer" or "as of" for history. Git holds the history.
- The same words describing current behaviour are fine ("a tab that is no
  longer open"): the warning asks you to look, not to reword.
