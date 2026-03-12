import { describe, it, expect } from 'vitest';
import { resolve } from 'node:path';
import { discoverFiles, getRelativePath, filterByExtension } from '../../src/core/file-discovery.js';
import { DEFAULT_CONFIG } from '../../src/core/config.js';
import type { SurgeonConfig } from '../../src/types/index.js';

const FIXTURES_DIR = resolve(__dirname, '../fixtures');

describe('discoverFiles', () => {
  it('should discover TypeScript files in a directory', async () => {
    const config: SurgeonConfig = {
      ...DEFAULT_CONFIG,
      rootDir: resolve(FIXTURES_DIR, 'simple-project'),
      include: ['**/*.ts'],
      exclude: ['**/node_modules/**'],
    };

    const result = await discoverFiles(config);

    expect(result.count).toBeGreaterThan(0);
    expect(result.files.every((f) => f.endsWith('.ts'))).toBe(true);
  });

  it('should respect exclude patterns', async () => {
    const config: SurgeonConfig = {
      ...DEFAULT_CONFIG,
      rootDir: resolve(FIXTURES_DIR, 'simple-project'),
      include: ['**/*.ts'],
      exclude: ['**/unused.ts'],
    };

    const result = await discoverFiles(config);

    expect(result.files.some((f) => f.includes('unused.ts'))).toBe(false);
  });
});

describe('getRelativePath', () => {
  it('should return relative path from root', () => {
    const rootDir = '/project';
    const absolutePath = '/project/src/index.ts';

    const result = getRelativePath(absolutePath, rootDir);

    expect(result).toBe('src/index.ts');
  });
});

describe('filterByExtension', () => {
  it('should filter files by extension', () => {
    const files = ['/a/file.ts', '/a/file.js', '/a/file.tsx', '/a/file.json'];

    const result = filterByExtension(files, ['.ts', '.tsx']);

    expect(result).toEqual(['/a/file.ts', '/a/file.tsx']);
  });

  it('should handle extensions without dot prefix', () => {
    const files = ['/a/file.ts', '/a/file.js'];

    const result = filterByExtension(files, ['ts']);

    expect(result).toEqual(['/a/file.ts']);
  });
});
