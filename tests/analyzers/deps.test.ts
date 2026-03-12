import { describe, it, expect } from 'vitest';
import { resolve } from 'node:path';
import { depsAnalyzer } from '../../src/analyzers/deps.analyzer.js';
import { createContext } from '../../src/core/context.js';
import { loadConfig } from '../../src/core/config.js';

const FIXTURES_DIR = resolve(__dirname, '../fixtures');

describe('depsAnalyzer', () => {
  it('should have correct name and description', () => {
    expect(depsAnalyzer.name).toBe('deps');
    expect(depsAnalyzer.description).toBeTruthy();
  });

  it('should detect circular dependencies', async () => {
    const config = await loadConfig({
      cwd: resolve(FIXTURES_DIR, 'circular-deps'),
    });

    const context = await createContext(config);
    const result = await depsAnalyzer.analyze(context);

    // Should find the a.ts <-> b.ts cycle
    const cycles = result.findings.filter((f) => f.type === 'circular-dependency');
    expect(cycles.length).toBeGreaterThan(0);

    // Check that the cycle includes both files
    const cyclePaths = cycles.flatMap((c) => c.metadata?.cyclePath ?? []);
    expect(cyclePaths.some((p) => p.includes('a.ts'))).toBe(true);
    expect(cyclePaths.some((p) => p.includes('b.ts'))).toBe(true);
  });

  it('should not report cycles in non-circular project', async () => {
    const config = await loadConfig({
      cwd: resolve(FIXTURES_DIR, 'simple-project'),
    });

    const context = await createContext(config);
    const result = await depsAnalyzer.analyze(context);

    const cycles = result.findings.filter((f) => f.type === 'circular-dependency');
    expect(cycles.length).toBe(0);
  });

  it('should return dependency stats', async () => {
    const config = await loadConfig({
      cwd: resolve(FIXTURES_DIR, 'simple-project'),
    });

    const context = await createContext(config);
    const result = await depsAnalyzer.analyze(context);

    expect(result.stats.filesAnalyzed).toBeGreaterThan(0);
    expect(typeof result.stats.totalImports).toBe('number');
    expect(typeof result.stats.maxDepth).toBe('number');
    expect(result.duration).toBeGreaterThan(0);
  });
});
