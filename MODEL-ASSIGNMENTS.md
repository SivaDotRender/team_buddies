# Model assignments

Use model tiers rather than permanently tying the project to particular model brands. Provider-qualified IDs change, and the cheapest model may not be the best value for a particular task.

| Agent | Suggested tier | Why |
|---|---|---|
| game-researcher | Cheap | Repository inventory and documentation |
| asset-researcher | Cheap | Asset inventory and format classification |
| gameplay-analyst | Cheap | Structured mechanics documentation |
| ai-researcher | Cheap/medium | Behaviour analysis and inference |
| game-architect | Strong | System boundaries and difficult trade-offs |
| netcode-engineer | Strong/medium | Authoritative simulation and synchronization |
| qa-engineer | Cheap/medium | Test execution, evidence collection, triage |
| gameplay-engineer | Strong | Core gameplay, physics, difficult implementation |
| client-engineer | Medium/strong | Rendering, UI, client integration |

## Suggested initial policy

- Use the cheapest capable model for research and routine test execution.
- Use a stronger model for architecture, concurrency bugs, netcode, and complex reverse engineering.
- Keep implementation model choice flexible; benchmark on a small, representative task.
- Do not let research agents spawn nested agents.
- Keep the orchestrator responsible for integration and decisions.

## Configuration

The `.pi/settings.example.json` file demonstrates per-agent model overrides. Copy it to `.pi/settings.json`, then replace the placeholders with exact model IDs shown by `pi models`.

If a model override fails to resolve, remove that override and verify the provider/model ID before retrying. Never assume a model alias is valid across providers.
