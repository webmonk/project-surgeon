import { describe, it, expect } from 'vitest';
import { loadConfig, DEFAULT_CONFIG, generateConfigTemplate } from '../../src/core/config.js';

describe('loadConfig', () => {
  it('should return default config when no options provided', async () => {
    const config = await loadConfig({});

    expect(config.include).toEqual(DEFAULT_CONFIG.include);
    expect(config.exclude).toEqual(DEFAULT_CONFIG.exclude);
    expect(config.maxFileLines).toBe(DEFAULT_CONFIG.maxFileLines);
    expect(config.maxFunctionLines).toBe(DEFAULT_CONFIG.maxFunctionLines);
  });

  it('should use provided cwd', async () => {
    const config = await loadConfig({ cwd: '/custom/path' });

    expect(config.rootDir).toBe('/custom/path');
  });

  it('should enable json reporter when --json flag is set', async () => {
    const config = await loadConfig({ json: true });

    expect(config.reporters).toEqual(['json']);
  });
});

describe('DEFAULT_CONFIG', () => {
  it('should have all analyzers enabled by default', () => {
    expect(DEFAULT_CONFIG.analyzers.deadcode.enabled).toBe(true);
    expect(DEFAULT_CONFIG.analyzers.deps.enabled).toBe(true);
    expect(DEFAULT_CONFIG.analyzers.env.enabled).toBe(true);
    expect(DEFAULT_CONFIG.analyzers.size.enabled).toBe(true);
  });

  it('should have sensible defaults for thresholds', () => {
    expect(DEFAULT_CONFIG.maxFileLines).toBe(500);
    expect(DEFAULT_CONFIG.maxFunctionLines).toBe(50);
  });

  it('should exclude common directories', () => {
    expect(DEFAULT_CONFIG.exclude).toContain('**/node_modules/**');
    expect(DEFAULT_CONFIG.exclude).toContain('**/dist/**');
  });
});

describe('generateConfigTemplate', () => {
  it('should generate valid JS config template', () => {
    const template = generateConfigTemplate('js');

    expect(template).toContain('export default');
    expect(template).toContain('include:');
    expect(template).toContain('exclude:');
    expect(template).toContain('analyzers:');
  });

  it('should generate valid JSON config template', () => {
    const template = generateConfigTemplate('json');
    const parsed = JSON.parse(template);

    expect(parsed.include).toBeDefined();
    expect(parsed.exclude).toBeDefined();
    expect(parsed.analyzers).toBeDefined();
  });
});
