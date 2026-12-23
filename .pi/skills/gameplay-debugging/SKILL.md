---
name: gameplay-debugging
description: Diagnose and fix gameplay simulation problems involving movement, physics, collision, weapons, projectiles, crates, damage, and match rules. Use when gameplay behavior is incorrect, unstable, non-deterministic, or difficult to reproduce.
---

# Gameplay Debugging

## Architecture constraints

- Treat `packages/game-core/` (or the project's documented simulation package) as the source of gameplay rules.
- Keep simulation logic independent of rendering, DOM, and client UI.
- The authoritative server owns gameplay outcomes in multiplayer.
- Human and AI players must use the same gameplay command and simulation interfaces.
- Do not implement a second client-side version of authoritative mechanics.

## Debugging workflow

1. Reproduce the issue with the smallest reliable scenario.
2. Identify whether the defect is in input translation, simulation, collision, networking, or presentation.
3. Read the relevant mechanics research and open questions. Separate verified original-game behavior from remake decisions.
4. Inspect the simulation tick/update order, coordinate systems, units, timestep, collision layers, and ownership of state.
5. Add a focused regression test before or alongside the fix.
6. Make the smallest change that addresses the root cause.
7. Run relevant unit, integration, and multiplayer tests.

## Physics and movement

- Check units and coordinate conventions before changing constants.
- Check timestep handling and whether behavior changes with frame rate.
- Prefer fixed-step simulation where the architecture supports it; keep rendering interpolation separate.
- Check collision masks, hitboxes, ground/air state, velocity, acceleration, friction, and edge conditions.
- Avoid arbitrary physics constants without documenting their source or tuning rationale.
- For tunneling or missed collisions, inspect movement distance per step and collision detection strategy.

## Combat and interactions

- Trace the full action path: player command → validation → simulation → collision/hit resolution → damage/state update → replicated event.
- Validate ownership, range, cooldown, ammunition/resources, team rules, and match phase on the authoritative side.
- Ensure damage and scoring cannot be applied twice due to retries or duplicate messages.
- Test boundary cases such as simultaneous hits, destruction, death, respawn, and match end.

## Crates and random outcomes

- Keep crate selection, spawn rules, contents, and recipes data-driven where practical.
- Make random outcomes reproducible through an explicit seed or injected random source in tests.
- Do not silently invent crate contents or mechanics that research has not verified.
- Test invalid crate configurations and empty or unavailable pools.

## Debug output

Use structured, temporary diagnostics. Include tick/frame, entity IDs, positions, velocities, state transitions, and relevant command IDs where useful. Remove noisy logs before completion or put them behind the project's debug logger.

## Definition of done

- Root cause is understood and documented.
- A regression test reproduces the original failure and passes after the fix.
- Human and AI inputs follow the same simulation path.
- No client-authoritative gameplay outcome was introduced.
- Relevant tests pass and remaining uncertainty is stated.
