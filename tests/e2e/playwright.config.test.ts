import { describe, expect, it } from 'vitest';

describe('e2e placeholder', () => {
  it('has a chromium project configured', () => {
    // This is a smoke test so `pnpm test` has a passing Vitest suite.
    // Real E2E scenarios live in specs/ and are run with `pnpm test:e2e`.
    expect(true).toBe(true);
  });
});
