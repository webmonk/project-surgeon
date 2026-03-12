import { describe, it, expect } from 'vitest';
import { resolve } from 'node:path';
import { deadcodeAnalyzer } from '../../src/analyzers/deadcode.analyzer.js';
import { createContext } from '../../src/core/context.js';
import { loadConfig } from '../../src/core/config.js';

const FIXTURES_DIR = resolve(__dirname, '../fixtures');

describe('deadcodeAnalyzer', () => {
  it('should have correct name and description', () => {
    expect(deadcodeAnalyzer.name).toBe('deadcode');
    expect(deadcodeAnalyzer.description).toBeTruthy();
  });

  it('should detect unused files', async () => {
    const config = await loadConfig({
      cwd: resolve(FIXTURES_DIR, 'simple-project'),
    });

    const context = await createContext(config);
    const result = await deadcodeAnalyzer.analyze(context);

    // Should find the unused.ts file
    const deadFiles = result.findings.filter((f) => f.type === 'dead-file');
    expect(deadFiles.some((f) => f.file.includes('unused.ts'))).toBe(true);
  });

  it('should detect unused exports', async () => {
    const config = await loadConfig({
      cwd: resolve(FIXTURES_DIR, 'simple-project'),
    });

    const context = await createContext(config);
    const result = await deadcodeAnalyzer.analyze(context);

    // Should find unused exports like formatDate, DEBUG_MODE, unusedHelper
    const unusedExports = result.findings.filter((f) => f.type === 'unused-export');
    const exportNames = unusedExports.map((f) => f.metadata?.exportName);

    expect(exportNames).toContain('formatDate');
    expect(exportNames).toContain('DEBUG_MODE');
    expect(exportNames).toContain('unusedHelper');
  });

  it('should not flag used exports', async () => {
    const config = await loadConfig({
      cwd: resolve(FIXTURES_DIR, 'simple-project'),
    });

    const context = await createContext(config);
    const result = await deadcodeAnalyzer.analyze(context);

    const unusedExports = result.findings.filter((f) => f.type === 'unused-export');
    const exportNames = unusedExports.map((f) => f.metadata?.exportName);

    // These are used and should not be in the list
    expect(exportNames).not.toContain('helper');
    expect(exportNames).not.toContain('formatMessage');
  });

  it('should return stats', async () => {
    const config = await loadConfig({
      cwd: resolve(FIXTURES_DIR, 'simple-project'),
    });

    const context = await createContext(config);
    const result = await deadcodeAnalyzer.analyze(context);

    expect(result.stats.filesAnalyzed).toBeGreaterThan(0);
    expect(typeof result.stats.deadFiles).toBe('number');
    expect(typeof result.stats.unusedExports).toBe('number');
    expect(result.duration).toBeGreaterThan(0);
  });
});
