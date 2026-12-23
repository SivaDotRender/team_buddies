/**
 * Stub conversion functions from original PlayStation formats to runtime assets.
 *
 * Full implementations will emit glTF, PNG/WebP/Opus, and JSON sidecars.
 */

import type { TimTexture, LodModel, PlacementData, TerrainData } from './extract.js';

export interface ConvertedTexture {
  id: string;
  pngBuffer: ArrayBuffer;
  width: number;
  height: number;
}

export interface ConvertedModel {
  id: string;
  glbBuffer: ArrayBuffer;
}

export interface ConvertedLevel {
  id: string;
  glbBuffer: ArrayBuffer;
  sidecar: unknown;
}

export function convertTexture(texture: TimTexture, id: string): ConvertedTexture {
  void texture;
  void id;
  throw new Error('convertTexture not implemented');
}

export function convertModel(model: LodModel, id: string): ConvertedModel {
  void model;
  void id;
  throw new Error('convertModel not implemented');
}

export function convertLevel(
  terrain: TerrainData,
  placement: PlacementData,
  id: string
): ConvertedLevel {
  void terrain;
  void placement;
  void id;
  throw new Error('convertLevel not implemented');
}
