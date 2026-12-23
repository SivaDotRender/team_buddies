import { describe, it, expect } from 'vitest';
import {
  ASSET_PIPELINE_VERSION,
  verifyManifest,
  generateManifest,
  parseBind,
  parseTim,
  parseLod,
  parsePld,
  parsePnd,
} from './index.js';

describe('asset-pipeline', () => {
  it('exports version', () => {
    expect(ASSET_PIPELINE_VERSION).toBe('0.1.0');
  });

  it('validates a generated manifest', () => {
    const manifest = generateManifest();
    const result = verifyManifest(manifest);
    expect(result.valid).toBe(true);
    expect(result.errors).toBeUndefined();
  });

  it('rejects an invalid manifest', () => {
    const result = verifyManifest({ version: 'bad' });
    expect(result.valid).toBe(false);
    expect(result.errors).toBeDefined();
    expect(result.errors!.length).toBeGreaterThan(0);
  });

  it('extraction stubs throw not implemented', () => {
    expect(() => parseBind(new ArrayBuffer(0))).toThrow('not implemented');
    expect(() => parseTim(new ArrayBuffer(0))).toThrow('not implemented');
    expect(() => parseLod(new ArrayBuffer(0))).toThrow('not implemented');
    expect(() => parsePld(new ArrayBuffer(0))).toThrow('not implemented');
    expect(() => parsePnd(new ArrayBuffer(0))).toThrow('not implemented');
  });
});
