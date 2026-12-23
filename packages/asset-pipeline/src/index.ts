import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv, { type ErrorObject, type ValidateFunction } from 'ajv';
import addFormats from 'ajv-formats';

const __dirname = dirname(fileURLToPath(import.meta.url));

function resolveSchemaPath(): string {
  const distPath = resolve(__dirname, 'manifest.schema.json');
  if (existsSync(distPath)) return distPath;
  return resolve(__dirname, '../../../assets/manifest.schema.json');
}

const schemaPath = resolveSchemaPath();

let validateManifestFn: ValidateFunction | null = null;

function loadManifestSchema(): Record<string, unknown> {
  const schema = JSON.parse(readFileSync(schemaPath, 'utf-8')) as Record<string, unknown>;
  const properties = (schema.properties ?? {}) as Record<string, unknown>;
  const schemaMeta = (properties.$schema ?? {}) as Record<string, unknown>;
  if (schemaMeta.format === 'uri') {
    schemaMeta.format = 'uri-reference';
  }
  return schema;
}

function getValidator(): ValidateFunction {
  if (validateManifestFn) return validateManifestFn;
  const ajv = new Ajv({ strict: false });
  addFormats(ajv);
  const schema = loadManifestSchema();
  validateManifestFn = ajv.compile(schema);
  return validateManifestFn;
}

export function verifyManifest(manifest: unknown): { valid: boolean; errors?: string[] } {
  try {
    const validate = getValidator();
    const valid = validate(manifest) as boolean;
    if (!valid) {
      const errors =
        validate.errors?.map(
          (err: ErrorObject) => `${err.instancePath || '/'}: ${err.message ?? 'invalid'}`
        ) ?? [];
      return { valid: false, errors };
    }
    return { valid: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { valid: false, errors: [message] };
  }
}

export const ASSET_PIPELINE_VERSION = '0.1.0';

export * from './extract.js';
export * from './convert.js';
export * from './manifest.js';
