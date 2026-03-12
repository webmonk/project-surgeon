import { describe, it, expect } from 'vitest';
import { resolve } from 'node:path';
import { envAnalyzer } from '../../src/analyzers/env.analyzer.js';
import { createContext } from '../../src/core/context.js';
import { loadConfig } from '../../src/core/config.js';

const FIXTURES_DIR = resolve(__dirname, '../fixtures');

describe('envAnalyzer', () => {
  it('should have correct name and description', () => {
    expect(envAnalyzer.name).toBe('env');
    expect(envAnalyzer.description).toBeTruthy();
  });

  it('should detect missing env variables', async () => {
    const config = await loadConfig({
      cwd: resolve(FIXTURES_DIR, 'env-mismatch'),
    });

    const context = await createContext(config);
    const result = await envAnalyzer.analyze(context);

    // Should find API_KEY and SECRET_TOKEN as missing
    const missing = result.findings.filter((f) => f.type === 'missing-env-var');
    const varNames = missing.map((f) => f.metadata?.variableName);

    expect(varNames).toContain('API_KEY');
    expect(varNames).toContain('SECRET_TOKEN');
  });

  it('should detect unused env variables', async () => {
    const config = await loadConfig({
      cwd: resolve(FIXTURES_DIR, 'env-mismatch'),
    });

    const context = await createContext(config);
    const result = await envAnalyzer.analyze(context);

    // Should find OLD_API_KEY and UNUSED_VAR as unused
    const unused = result.findings.filter((f) => f.type === 'unused-env-var');
    const varNames = unused.map((f) => f.metadata?.variableName);

    expect(varNames).toContain('OLD_API_KEY');
    expect(varNames).toContain('UNUSED_VAR');
  });

  it('should not flag used env variables as missing', async () => {
    const config = await loadConfig({
      cwd: resolve(FIXTURES_DIR, 'env-mismatch'),
    });

    const context = await createContext(config);
    const result = await envAnalyzer.analyze(context);

    // DATABASE_URL is both defined and used
    const missing = result.findings.filter((f) => f.type === 'missing-env-var');
    const varNames = missing.map((f) => f.metadata?.variableName);

    expect(varNames).not.toContain('DATABASE_URL');
  });

  it('should return env stats', async () => {
    const config = await loadConfig({
      cwd: resolve(FIXTURES_DIR, 'env-mismatch'),
    });

    const context = await createContext(config);
    const result = await envAnalyzer.analyze(context);

    expect(result.stats.filesAnalyzed).toBeGreaterThan(0);
    expect(typeof result.stats.definedVariables).toBe('number');
    expect(typeof result.stats.usedVariables).toBe('number');
    expect(typeof result.duration).toBe('number');
  });
});
