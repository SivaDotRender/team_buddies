# Assets Directory

This directory is the asset workspace for the Team Buddies web remake.

## Layout

- `source/` — **Original copyrighted game assets.** Must remain local and is ignored by Git. Do not commit disc images, extracted files, or raw binaries.
- `converted/` — Deterministic outputs from the source assets (e.g. glTF, PNG, Opus). Keep local unless cleared for redistribution.
- `generated/` — Newly authored or enhanced derivative assets created for the remake.
- `manifest.json` — Asset inventory and runtime bindings. Populated by the pipeline after conversion.
- `manifest.schema.json` — JSON Schema defining the manifest structure.

## Pipeline entry points

The pipeline lives in `packages/asset-pipeline/` once format analysis is complete.

## Rules

1. Never modify files in `source/`.
2. Never commit copyrighted data.
3. Every converted/generated asset must be registered in `manifest.json` and marked `verified` only after QA passes.
