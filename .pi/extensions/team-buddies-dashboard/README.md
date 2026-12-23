# Team Buddies Dashboard

A lightweight project-focused TUI extension for Pi that surfaces agent status,
roadmap progress, and git state without maintaining a separate source of truth.

## What it adds

| Feature | Command / UI | Source of truth |
|---|---|---|
| Agent dashboard | `/agents` | `.pi/agents/*.md`, session tool executions |
| Project roadmap | `/project` | `AGENTS.md` milestones + filesystem deliverables |
| Git status | `/git` | Local `git` repository (read-only) |
| Persistent status widget | Above the editor | `AGENTS.md`, current model, git branch, active agents |

## Installation

The extension lives at `.pi/extensions/team-buddies-dashboard/`. Pi
auto-discovers extensions in `.pi/extensions/` on startup, so no settings
changes are required.

## Usage

In an interactive Pi session inside the project:

- `/agents` — list configured project agents, see which are running/completed,
  inspect the most recent result, and abort the current run.
- `/project` — view roadmap milestones, their derived status, and relevant docs.
- `/git` — view current branch, modified/untracked files, and recent commits.

The status widget appears above the editor automatically and updates as the
session evolves.

## Design notes

- **Read-only**: `/git` never commits, pushes, or modifies repository state.
- **Failsafe**: all event handlers are wrapped so Pi starts normally even if the
  extension encounters an error.
- **Compact**: custom screens use `ListScreen` and cache rendered output to avoid
  excessive terminal redraws.
- **Native APIs**: uses `ctx.ui.setWidget`, `ctx.ui.custom`, `ctx.ui.setStatus`,
  `pi.exec`, `pi.getSettings`, `parseFrontmatter`, and session events.

## Agent status semantics

The dashboard distinguishes:

- **idle** — configured, no recent run
- **running** — tool execution in progress for this agent
- **waiting** — reserved for future queued state
- **blocked** — cannot proceed (e.g., dependency not met)
- **completed** — tool execution finished successfully
- **failed** / **aborted** — tool execution errored or was stopped

Agent runs are detected from `tool_execution_start` / `tool_execution_end`
events. A tool call is attributed to an agent when:

1. The tool name matches a configured agent name, or
2. The tool is named `subagent` and its `agent` argument matches a configured
   agent.

## Roadmap derivation

`/project` parses the "Development Roadmap" section of `AGENTS.md` and maps each
milestone to a small set of expected deliverable paths. A milestone is marked:

- **completed** if all expected deliverables exist
- **in-progress** if some exist
- **blocked** if a prior milestone is not completed
- **not-started** otherwise

This is intentionally heuristic: the extension does not replace project
planning, it just surfaces the current state of project files.

## Tests

Pure state, parsing, and git helpers are tested with Node's built-in runner:

```bash
node --test .pi/extensions/team-buddies-dashboard/test/state.test.ts
```

A smoke test verifies the extension registers the expected commands and events:

```bash
node .pi/extensions/team-buddies-dashboard/test/verify-load.cjs
```

## Files

- `index.ts` — entry point, event wiring, commands
- `agents.ts` — agent discovery and settings override merging
- `project.ts` — roadmap parsing and milestone status derivation
- `git.ts` — read-only git status/log parsers
- `state.ts` — pure state types and update logic
- `ui.ts` — shared TUI components and renderers
- `test/` — unit and smoke tests
