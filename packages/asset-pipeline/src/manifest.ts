/**
 * Manifest generation for the runtime asset inventory.
 */

export interface Manifest {
  $schema: string;
  version: string;
  sourceSku: {
    region: string;
    discId: string;
    sha1: string;
    extractedBy: string;
    extractedAt: string;
  };
  assetFamilies: string[];
  models: unknown[];
  textures: unknown[];
  materials: unknown[];
  animations: unknown[];
  audio: unknown[];
  levels: unknown[];
  ui: unknown[];
}

export function generateManifest(): Manifest {
  return {
    $schema: './manifest.schema.json',
    version: '0.1.0',
    sourceSku: {
      region: 'UNKNOWN',
      discId: 'UNKNOWN',
      sha1: '0'.repeat(40),
      extractedBy: '@team-buddies/asset-pipeline',
      extractedAt: new Date().toISOString(),
    },
    assetFamilies: ['models', 'textures', 'materials', 'animations', 'audio', 'levels', 'ui'],
    models: [],
    textures: [],
    materials: [],
    animations: [],
    audio: [],
    levels: [],
    ui: [],
  };
}
