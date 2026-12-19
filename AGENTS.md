# Agentbox

Runs personal Claude Code and Codex sessions in a version-pinned, non-root
Docker container on macOS. `README.md` and `docs/` describe the behaviour, and
the code follows them. A change to behaviour changes its docs in the same pull
request.

## Rules

- **Read first:** `README.md` and the page in `docs/` that covers what you
  change, before changing behaviour.
- **Keep the user path direct:** installation, then `agentbox claude` or
  `agentbox codex`. `setup` and `doctor` are never prerequisites.
- **Keep the guarantees:** the payload-free, non-root runtime; exact manifest
  identities; immutable prepared snapshots; atomic activation; isolated
  validation; documented credential routing.
- **`0.0.0` is the source sentinel.** Release automation owns published
  versions, URLs and checksums. Never bump them by hand.
- **No vendor executables** in the repository, the runtime image or the
  release archive. Launch agents from a checkout with `scripts/dev.sh`.
- **One home per fact.** The command grammar lives in `cli.json`; what a
  session can reach lives in `docs/security.md`. Everything else links to them
  or is checked against them (`changing-the-cli`).
- **Keep in sync** public behaviour, the docs, the completions, packaging, the
  site in `site/` and the deterministic tests. A check that can catch a drift
  is better than a rule that asks you to remember it.
- **A fix starts red:** its test fails on the code before the fix. A test is
  never weakened or skipped to pass.
- **Review before calling a step done:** a fresh agent or person that did not
  write the change reviews the final diff. Fix what it finds, or answer it in
  the pull request.

## Commands

Run what the change calls for, then report any command you could not run, and
why: a check that did not run has not passed.

| you changed                                      | run                                                                                                   |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| a command, selector, option or flag (`cli.json`) | `npm run docs:reference`, commit what it writes, then below                                           |
| `libexec/`, `bin/`, `completions/` or `runtime/` | `npm run check`                                                                                       |
| a page in `README.md` or `docs/`                 | `npm run docs:lint`, `npm test`, and the site's build below                                           |
| the site, in `site/`                             | `npm test`, then in `site/`: `npm run check`, `npm run build`, and `npx wrangler dev` for its hosting |
| a skill, or this file                            | `npm run docs:check`, `npm test`                                                                      |
| anything, before pushing                         | `npm run check`, and `npm run docs:lint` for docs                                                     |

`npm run check` and `make check` are the same gate, and need no network;
`npm run docs:check` is its quick part for a docs edit.
`npm run docs:lint` needs Vale: run `npm run docs:setup` once; CI runs it
beside the gate. A check that fails names the file and the fix.

## Skills

A procedure, and a rule for one part of the repository, live in a skill. Read
the skill before that work. Each is a file, `.agents/skills/<name>/SKILL.md`,
linked from `.claude/skills/`.

| before you                                                      | read               |
| --------------------------------------------------------------- | ------------------ |
| add, remove or change a command, selector, option or flag       | `changing-the-cli` |
| write or edit `README.md`, a page in `docs/` or the site's copy | `docs-voice`       |
| call a docs change done                                         | `review-docs`      |

## What goes in this file

An agent loads this file whole at the start of every session, so it holds what
every change needs and nothing else. The same goes for a skill, which is loaded
whole when its work comes up.

- A line is added here when an agent got something wrong without it.
- A procedure, or a rule for one part of the repository, goes in a skill.
- What a tool can read from the code is left out of this file and of a skill.
- Each file has a ceiling, held by `tests/agent-files.test.mjs`. To go over it,
  cut something, move it to a skill, or raise the ceiling in the same pull
  request and say why.

## Changes made with a coding agent

The person who opens a pull request answers for all of it, whoever or whatever
wrote it. A commit message and a pull request description name no tool: no
`Co-Authored-By` line for an agent, and no "generated with" line.
