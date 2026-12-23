---
name: network-debugging
description: Diagnose multiplayer networking, authoritative state, message ordering, latency, desynchronization, and reconnect problems. Use when sessions or matches behave differently across clients or network failures occur.
---

# Network Debugging

## Authority model

- The server is authoritative for session membership, host permissions, teams, readiness, match lifecycle, gameplay outcomes, and results unless the architecture explicitly documents otherwise.
- Clients send intent/commands; they do not decide authoritative outcomes.
- Follow the contracts in `packages/game-protocol/` and the architecture documents. Do not create parallel message formats.

## Debugging workflow

1. Reproduce with at least two independent clients.
2. Identify the affected lifecycle phase: connect, lobby, ready-up, start, active match, results, rematch, or reconnect.
3. Capture client logs and server logs with timestamps and correlation/session IDs.
4. Trace the message end to end: client command → transport → validation → authoritative state transition → broadcast/response → client state update.
5. Determine whether the issue is transport, protocol validation, server logic, ordering, stale state, duplicate delivery, or client presentation.
6. Add a regression test that exercises the actual network boundary.
7. Verify the fix with multiple clients and relevant failure scenarios.

## Protocol and state

- Validate message schemas at trust boundaries.
- Reject unknown, malformed, unauthorized, stale, or out-of-phase commands safely.
- Make commands idempotent where retries are possible; use command IDs or sequence numbers when appropriate.
- Define ordering and version semantics explicitly rather than relying on incidental transport behavior.
- Distinguish authoritative snapshots, incremental updates, transient events, and client-only presentation state.
- Handle reconnect by re-establishing identity and reconciling the client with current authoritative state. Do not trust stale client state as truth.

## Common failure classes

Investigate:
- Race conditions during simultaneous joins, ready changes, or match start.
- Duplicate commands and repeated event handling.
- Missing or reordered updates.
- Stale session membership and ghost players.
- Host disconnect and host-transfer policy.
- Reconnect after lobby or match transitions.
- Slow clients, backpressure, timeouts, and heartbeat failure.
- Invalid team/configuration changes after the match starts.
- Client prediction or interpolation diverging from server authority.

## Security

Treat every client message as untrusted. Enforce authorization and game rules on the server. Never rely on hidden UI controls as access control. Avoid logging tokens, credentials, or sensitive connection data.

## Evidence and completion

Document the failing sequence, expected and actual state transitions, relevant message IDs, and logs. A fix is complete only after a regression test passes across the real client-server boundary and no client can force an unauthorized authoritative state change.
