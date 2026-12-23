# Setup

These instructions assume macOS or Linux, a working terminal, and an installed Pi CLI.

## 1. Check prerequisites

```bash
node --version
npm --version
pi --version
```

Use a current Node.js LTS release. The current `pi-subagents` package requires Pi 1.2.0 or newer; check the package documentation if your installed version is older.

Install pnpm if needed:

```bash
corepack enable
corepack prepare pnpm@latest --activate
pnpm --version
```

## 2. Create the repository

If you downloaded the starter archive, unzip it and enter the project:

```bash
unzip team-buddies-pi-starter.zip
cd team-buddies-pi-starter
```

Alternatively, create a new repository and copy the starter files into it.

Initialize Git:

```bash
git init
git add .
git commit -m "chore: initialize Team Buddies project instructions"
```

## 3. Install Pi subagents

```bash
pi install npm:pi-subagents
```

The current package requires Pi 1.2.0 or newer. Review third-party package source and permissions before installing it.

Optional: install Pi web access if you want child agents to research external websites and documentation:

```bash
pi install npm:pi-web-access
```

For the first discovery pass, agents can also inspect repositories with `git clone` and local tools. Web access is not a prerequisite for reading a cloned repository.

## 4. Add the project files

Ensure the project contains:

```text
.pi/
  settings.json
  agents/
    game-researcher.md
    asset-researcher.md
    gameplay-analyst.md
    ai-researcher.md
    game-architect.md
    netcode-engineer.md
    qa-engineer.md
```

Copy the model template:

```bash
cp .pi/settings.example.json .pi/settings.json
```

Edit `.pi/settings.json` and replace every `REPLACE_WITH_...` model value with an exact provider/model ID available in your Pi model registry. Do not leave placeholders in the active settings file.

You can inspect available models with:

```bash
pi models
```

Model IDs vary by provider and account. Configure your provider credentials using Pi's normal provider setup; do not put API keys in this repository.

If you want to start without model overrides, you can omit the `agentOverrides` block and let child agents inherit the active Pi model.

## 5. Trust and open the project

From the repository root:

```bash
pi
```

If Pi asks whether to trust project configuration, review the files and approve only if you trust them. Project agent definitions and settings are executable-influence configuration: inspect them before trusting.

If the agents are not discovered, check that:
- You are running Pi from the repository root.
- The files are in `.pi/agents/`.
- Each agent has valid YAML frontmatter with `name` and `description`.
- The project has been trusted.
- The installed subagents extension is loaded.

Use the extension's available agent-listing or doctor commands if provided by your installed version.

## 6. Verify the subagent setup

Ask Pi:

```text
List the available subagents and explain which model each one will use.
Do not modify any files.
```

Then test a small read-only task:

```text
Use game-researcher to inspect the existing Team Buddies level-editor
repository and summarize its documented formats. Do not modify this project.
```

Check that the child starts and returns a report. Confirm that the configured model is actually used.

## 7. Run the first research pass

Once the setup works, ask Pi:

```text
Read AGENTS.md and research/README.md. Launch game-researcher,
asset-researcher, gameplay-analyst, and ai-researcher in parallel.

Use the configured inexpensive models. Keep the agents read-only
with respect to application code. Have each agent save evidence-backed
reports under research/. Specifically investigate original multiplayer
modes, player/team limits, selectable worlds, crate availability and
selection, session/lobby flow, and match lifecycle. Clearly distinguish
verified original behaviour from proposed remake UX.

Wait for all four agents, reconcile conflicts, and update
research/open-questions.md. Do not start implementation yet.

Then invoke game-architect to design the full session-to-match flow:
create/join → configure world/crates/teams → ready up → play → results
→ rematch/return to lobby. The first playable milestone must cover this
end-to-end flow with at least two browser clients; do not build a
standalone single-player arena prototype.
```

Review the reports before asking the architect to design the vertical slice.

## 8. Add the application toolchain later

Do not install every game dependency before discovery. After the architect confirms the package layout, initialize the TypeScript workspace and add the selected libraries.

For browser QA, install Playwright in the relevant workspace and add scripts for:
- starting the client and server,
- running unit tests,
- running end-to-end tests,
- running a two-client multiplayer scenario.

A QA agent can run Playwright Test through the shell. If you later connect a Playwright MCP server, add its exact MCP server/tool selector to the QA agent's tool configuration only after verifying the registered names.

## 9. First acceptance checklist

- [ ] Pi version meets the extension's minimum.
- [ ] `pi-subagents` is installed.
- [ ] Project is trusted.
- [ ] Seven project agents are discoverable.
- [ ] Model IDs resolve successfully.
- [ ] A read-only subagent task succeeds.
- [ ] Four research agents can run in parallel.
- [ ] Research outputs cover worlds, crates, teams, multiplayer, and session/lobby lifecycle.
- [ ] Research separates verified original behaviour from remake proposals.
- [ ] The architect has defined the session-to-match lifecycle and first end-to-end milestone.
- [ ] No original game assets or disc images are committed.
