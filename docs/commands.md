<!-- Made from cli.json by scripts/cli-reference.mjs. Edit cli.json, then run `npm run docs:reference`. -->

# Command reference

Every command and option `agentbox` accepts. [Usage and operations](usage.md)
says when to use them, and `agentbox --help` prints the same grammar.

```sh
agentbox [--workspace-only] [--no-update] [claude|clauded|codex|codexd] [--] [ARG ...]
agentbox setup [--reset-selector]
agentbox update
agentbox rollback --accept-vendor-state-risk
agentbox doctor [--json]
agentbox info [--json]
agentbox help | -h | --help | --version
```

## Launching an agent

`agentbox [--workspace-only] [--no-update] [claude|clauded|codex|codexd] [--] [ARG ...]`

The selector chooses the agent. Everything after it is passed to the agent
unchanged.

| Selector | Runs |
| --- | --- |
| `claude` | Claude Code. It is the default when no selector is given. |
| `clauded` | Claude Code with `--dangerously-skip-permissions` added before your arguments. |
| `codex` | Codex with its own approval prompts. |
| `codexd` | Codex with `--dangerously-bypass-approvals-and-sandbox` added before your arguments. |

## Global options

A global option comes before the selector, at most once, in either order. It
does not apply to lifecycle commands.

| Option | Effect |
| --- | --- |
| `--workspace-only` | Mount only the current Git worktree, or the current directory outside Git, instead of the broad host paths. See [Workspace-only access](usage.md#workspace-only-access). |
| `--no-update` | Launch the release already selected, without preparing the installed one. |
| `--` | Ends Agentbox's own arguments. Everything after it goes to the agent unchanged, so `agentbox -- setup` sends `setup` to Claude. |

## Lifecycle commands

### `agentbox setup [--reset-selector]`

Prepare, verify, smoke-test in isolation and select both agents for the installed release, unless a manual rollback hold is active.

| Option | Effect |
| --- | --- |
| `--reset-selector` | After full validation, replace an invalid or held selection with the installed release, and discard its previous-selection history. |

### `agentbox update`

Upgrade the Homebrew package, then prepare its pinned release. A source checkout prints how to update it instead.

It takes no options.

### `agentbox rollback --accept-vendor-state-risk`

Verify and select the immediately previous managed release. Vendor-owned state is not reverted, which the required flag acknowledges.

| Option | Effect |
| --- | --- |
| `--accept-vendor-state-risk` | Required. Acknowledges that Claude's and Codex's own state is not rolled back. |

### `agentbox doctor [--json]`

Read-only integrity and engine diagnosis. It never runs vendor code, pulls, repairs or creates a container.

| Option | Effect |
| --- | --- |
| `--json` | Print the diagnosis as stable JSON. |

### `agentbox info [--json]`

Show the installed target and the active and previous selection, without creating state or contacting Docker or the network. An unrendered checkout reports `uninstalled`.

| Option | Effect |
| --- | --- |
| `--json` | Print the information as stable JSON. |

## Help and version

`agentbox help | -h | --help | --version`

They print and exit, after any global options, without preparing or launching
an agent.

| Command | Effect |
| --- | --- |
| `agentbox help` | Show Agentbox help. |
| `agentbox -h` | Show Agentbox help. |
| `agentbox --help` | Show Agentbox help. |
| `agentbox --version` | Show the Agentbox version. |
