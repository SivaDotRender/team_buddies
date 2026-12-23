---
name: asset-pipeline
description: Inventory, inspect, validate, convert, and optimize game assets such as 3D models, textures, audio, and animation files. Use when researching source assets or integrating assets into the game client.
---

# Asset Pipeline

## Goals

Create a traceable asset inventory and integrate assets without losing provenance, licensing information, or technical requirements.

## Inventory workflow

1. Inspect the repository's existing asset directories and build pipeline before adding tools or dependencies.
2. Record each asset's path, type, format, dimensions or polygon/texture details where relevant, file size, and intended use.
3. Record provenance and license status. Distinguish original project assets, user-provided assets, public-domain assets, permissively licensed assets, and assets with unclear rights.
4. Do not assume that an asset found online is free to use. Flag unclear or restrictive licensing for review.
5. Identify duplicates, unused assets, broken references, and assets that cannot be loaded by the current client pipeline.

## 3D models

For each model, inspect:
- File format and whether it imports in the current engine/toolchain.
- Scale, origin/pivot, orientation, hierarchy, and naming.
- Mesh count, polygon count, materials, UVs, normals, and texture dependencies.
- Animation clips, skeleton/rig compatibility, and looping behavior if animated.
- Collision geometry requirements; do not assume visual meshes are suitable physics colliders.

Prefer the project's established formats and import pipeline. Do not introduce a new conversion dependency without checking whether existing tooling already handles the format.

## Textures and materials

Check:
- Resolution, dimensions, color space, compression, and alpha/transparency.
- UV compatibility, material references, and missing texture files.
- Whether mipmaps and texture compression are appropriate for the target platform.
- Whether multiple assets can share materials or atlases without harming visual quality.

Avoid unnecessarily large textures and duplicate material instances.

## Audio and animation

Record format, sample rate, duration, channels, loop points, and licensing for audio. For animations, record clip names, duration, frame rate, skeleton requirements, and whether clips blend cleanly.

## Integration rules

- Keep source assets separate from generated/optimized outputs.
- Make conversion steps reproducible and document tool versions and commands.
- Do not overwrite source files during optimization.
- Use stable, descriptive filenames and avoid unexplained abbreviations.
- Ensure asset loading failures degrade gracefully and produce actionable diagnostics.
- Keep asset loading and rendering concerns out of authoritative gameplay simulation.

## Deliverables

Update the asset inventory with:
- Asset path and category.
- Provenance/license status and evidence.
- Technical properties.
- Intended game use.
- Conversion or optimization steps.
- Known issues and follow-up actions.

Do not claim an asset is cleared for release if its license or provenance is unknown.
