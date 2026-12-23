/**
 * Stub extraction functions for original PlayStation asset formats.
 *
 * These signatures define the pipeline contract. Full implementations will
 * parse the binary formats documented in `research/formats.md` using the
 * MIT-licensed level-editor parsers as a reference.
 */

export interface BindArchive {
  files: Array<{
    name: string;
    offset: number;
    size: number;
    data: ArrayBuffer;
  }>;
}

export interface TimTexture {
  width: number;
  height: number;
  bpp: 4 | 8 | 16 | 24;
  pixels: Uint8Array;
  clut?: Uint8Array;
}

export interface LodModel {
  name: string;
  lods: unknown[];
}

export interface PlacementData {
  sections: Record<number, unknown>;
}

export interface TerrainData {
  heightmap: Int16Array;
  tiles: unknown[];
  instances: unknown[];
}

export function parseBind(buffer: ArrayBuffer): BindArchive {
  void buffer;
  throw new Error('parseBind not implemented');
}

export function parseTim(buffer: ArrayBuffer): TimTexture {
  void buffer;
  throw new Error('parseTim not implemented');
}

export function parseLod(buffer: ArrayBuffer): LodModel {
  void buffer;
  throw new Error('parseLod not implemented');
}

export function parsePld(buffer: ArrayBuffer): PlacementData {
  void buffer;
  throw new Error('parsePld not implemented');
}

export function parsePnd(buffer: ArrayBuffer): TerrainData {
  void buffer;
  throw new Error('parsePnd not implemented');
}
