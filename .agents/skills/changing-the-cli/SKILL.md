---
name: changing-the-cli
description: Use when adding, removing or renaming an agentbox command, selector, global option or flag, or changing what one does or how it is described. cli.json is the one home of the grammar; this is the order to change everything else in.
---

# Changing the command line

`cli.json` is the one home of Agentbox's command grammar: every selector,
global option, lifecycle command and flag, with the short text the completions
show (`summary`) and the reference's sentence (`details`).
`tests/cli-contract.test.mjs` fails until every other place agrees with it.

## In this order

1. Change `cli.json`.
2. Run `npm run docs:reference`. It writes `docs/commands.md` and the grammar
   lines that open `usage()` in `libexec/host.sh`. Commit both. Never edit them
   by hand: the next run overwrites them, and the check fails until it does.
3. Change the launcher, `main()` in `libexec/host.sh`: the two lists that
   refuse global options before a lifecycle command, the dispatch arm, and the
   arm's own `usage: agentbox …` error, which must be the command's grammar
   line. Change the help's prose under the grammar if it describes the change.
4. Change the three completions in `completions/`. Bash offers the words. zsh
   and fish also show each word's `summary`, exactly (fish capitalises its
   first letter). Keep their prefix logic: global options only before a
   selector, at most once each.
5. Change `docs/usage.md` where it explains when to use the command, and
   `docs/security.md` if it changes what a session can reach. The site copy in
   `site/src/pages/index.astro` lists commands too.
6. Add or change the behaviour tests in `tests/cli.test.mjs`.
7. Run `npm run check`. The contract test names each place that disagrees with
   `cli.json`, and each documented command the launcher would refuse.

## The rules the contract test holds

- `agentbox --help` opens with the grammar `cli.json` makes.
- `main()` dispatches exactly the lifecycle commands of `cli.json`, and each
  refuses an unknown flag with `usage: ` and its grammar line, exit 64.
- Bash, zsh and fish offer exactly the words of `cli.json` at the root, after
  each global option, and after each lifecycle command; zsh and fish show each
  word's summary.
- Every `agentbox …` command in a Markdown file or the site's pages is one the
  launcher accepts, including each command of a pipeline or a list
  (`… && agentbox setup`). A line written with `[…]` must be a line of the
  grammar; otherwise `|` is a pipe.
