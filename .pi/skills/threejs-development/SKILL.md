---
name: threejs-development
description: Build and maintain the browser game presentation using Three.js, including scenes, cameras, input presentation, lighting, materials, animation, asset loading, and rendering performance. Use when implementing or debugging the game client.
---

# Three.js Development

## Project boundaries

- Work in the client application and follow existing package boundaries.
- Rendering is presentation, not the source of gameplay truth.
- Consume authoritative or shared simulation state through documented interfaces.
- Do not duplicate movement, collision, damage, weapon, crate, or match rules in rendering code.
- Check the installed Three.js version and existing project conventions before using APIs. Use Context7 or the official version-matched documentation when needed.

## Scene and lifecycle

- Keep scene creation, entity representation, and cleanup explicit.
- Avoid creating duplicate geometries, materials, textures, or event listeners during repeated updates.
- Dispose GPU resources when entities or scenes are removed, following Three.js ownership rules.
- Separate world/environment objects from dynamic entities and UI overlays.
- Keep coordinate systems, world scale, and camera conventions consistent with the game simulation.

## Entity presentation

- Map stable simulation entity IDs to client-side visual objects.
- Update visuals from simulation snapshots/interpolated state; do not let visual transforms overwrite authoritative state.
- Keep visual effects and animation cosmetic. They must not change collision or combat outcomes.
- Handle entities appearing, changing state, and disappearing without stale references or memory leaks.

## Input and camera

- Translate browser input into documented player commands.
- Handle focus, pointer lock, keyboard release, window blur, and input cancellation safely.
- Do not allow UI interactions to leak into gameplay controls.
- Keep camera smoothing and visual interpolation separate from authoritative movement.

## Assets and loading

- Use the established asset pipeline and loading manager.
- Show loading progress and actionable errors for missing or invalid assets.
- Cache shared resources where appropriate.
- Validate texture color spaces, model scale/orientation, material compatibility, and animation clips.
- Do not silently substitute unlicensed external assets.

## Performance

Measure before optimizing. Inspect draw calls, triangle counts, texture memory, shader/material variants, garbage collection, and frame time. Prefer instancing or batching for repeated static objects when it materially helps. Avoid per-frame allocations in hot update loops. Test on a representative lower-powered device or browser where practical.

## Accessibility and resilience

Provide readable UI overlays for lobby, HUD, and results. Ensure critical game state is not communicated only through color or sound. Handle resize, tab visibility changes, WebGL context loss, and asset-loading failures gracefully.

## Definition of done

- Rendering consumes shared/authoritative state without implementing gameplay rules.
- Scene and GPU resources are cleaned up correctly.
- Input focus and cancellation work reliably.
- Asset loading errors are visible and recoverable.
- Performance is measured and no obvious per-frame leaks or regressions remain.
- Relevant client and multiplayer acceptance tests pass.
