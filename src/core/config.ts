import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { SurgeonConfig, UserConfig, CliOptions } from '../types/index.js';
import { ConfigError } from './errors.js';

const CONFIG_FILES = ['surgeon.config.js', 'surgeon.config.mjs', 'surgeon.config.json'];

/**
 * Default configuration values
 */
export const DEFAULT_CONFIG: SurgeonConfig = {
  rootDir: process.cwd(),
  include: ['**/*.{ts,tsx,js,jsx,mts,mjs,cts,cjs}'],
  exclude: [
    '**/node_modules/**',
    '**/dist/**',
    '**/build/**',
    '**/coverage/**',
    '**/.git/**',
    '**/*.d.ts',
    '**/*.test.{ts,tsx,js,jsx}',
    '**/*.spec.{ts,tsx,js,jsx}',
    '**/tests/**',
    '**/__tests__/**',
    // Config files (loaded by tools, not imported)
    '**/eslint.config.{js,mjs,cjs}',
    '**/.eslintrc.{js,cjs}',
    '**/prettier.config.{js,mjs,cjs}',
    '**/vitest.config.{ts,js,mts,mjs}',
    '**/vite.config.{ts,js,mts,mjs}',
    '**/jest.config.{ts,js,mjs}',
    '**/rollup.config.{ts,js,mjs}',
    '**/webpack.config.{ts,js}',
    '**/tsconfig.json',
    '**/package.json',
  ],
  maxFileLines: 500,
  maxFunctionLines: 50,
  analyzers: {
    deadcode: { enabled: true },
    deps: { enabled: true },
    env: { enabled: true, files: ['.env'] },
    size: { enabled: true },
    complexity: { enabled: true },
    naming: { enabled: false },
    security: { enabled: true },
    imports: { enabled: false },
    a11y: { enabled: true },
  },
  outputDir: '.surgeon',
  reporters: ['terminal'],
};

/**
 * Load configuration from file and CLI options
 */
export async function loadConfig(options: CliOptions = {}): Promise<SurgeonConfig> {
  const rootDir = resolve(options.cwd ?? process.cwd());

  // Start with defaults
  let config: SurgeonConfig = {
    ...DEFAULT_CONFIG,
    rootDir,
  };

  // Load config file if exists
  const configPath = options.config ? resolve(rootDir, options.config) : findConfigFile(rootDir);

  if (configPath) {
    const userConfig = await loadConfigFile(configPath);
    config = mergeConfig(config, userConfig);
  }

  // Apply CLI overrides
  if (options.json) {
    config.reporters = ['json'];
  }

  return config;
}

/**
 * Find a config file in the given directory
 */
function findConfigFile(dir: string): string | null {
  for (const filename of CONFIG_FILES) {
    const filepath = join(dir, filename);
    if (existsSync(filepath)) {
      return filepath;
    }
  }
  return null;
}

/**
 * Load and parse a config file
 */
async function loadConfigFile(filepath: string): Promise<UserConfig> {
  try {
    if (filepath.endsWith('.json')) {
      const content = await readFile(filepath, 'utf-8');
      return JSON.parse(content) as UserConfig;
    }

    // For JS/MJS files, use dynamic import
    const fileUrl = pathToFileURL(filepath).href;
    const module = (await import(fileUrl)) as { default?: UserConfig };
    return module.default ?? {};
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new ConfigError(`Failed to load config file ${filepath}: ${message}`);
  }
}

/**
 * Deep merge user config into default config
 */
function mergeConfig(base: SurgeonConfig, user: UserConfig): SurgeonConfig {
  const merged: SurgeonConfig = { ...base };

  // Simple overrides
  if (user.rootDir !== undefined) merged.rootDir = resolve(user.rootDir);
  if (user.include !== undefined) merged.include = user.include;
  if (user.exclude !== undefined) merged.exclude = [...base.exclude, ...user.exclude];
  if (user.maxFileLines !== undefined) merged.maxFileLines = user.maxFileLines;
  if (user.maxFunctionLines !== undefined) merged.maxFunctionLines = user.maxFunctionLines;
  if (user.outputDir !== undefined) merged.outputDir = user.outputDir;
  if (user.reporters !== undefined) merged.reporters = user.reporters;

  // Merge analyzer configs
  if (user.analyzers) {
    merged.analyzers = {
      deadcode: { ...base.analyzers.deadcode, ...user.analyzers.deadcode },
      deps: { ...base.analyzers.deps, ...user.analyzers.deps },
      env: { ...base.analyzers.env, ...user.analyzers.env },
      size: { ...base.analyzers.size, ...user.analyzers.size },
      complexity: { ...base.analyzers.complexity, ...user.analyzers.complexity },
      naming: { ...base.analyzers.naming, ...user.analyzers.naming },
      security: { ...base.analyzers.security, ...user.analyzers.security },
      imports: { ...base.analyzers.imports, ...user.analyzers.imports },
      a11y: { ...base.analyzers.a11y, ...user.analyzers.a11y },
    };
  }

  return merged;
}

/**
 * Generate a default config file content
 */
export function generateConfigTemplate(format: 'js' | 'json'): string {
  if (format === 'json') {
    return JSON.stringify(
      {
        include: DEFAULT_CONFIG.include,
        exclude: ['**/node_modules/**', '**/dist/**'],
        maxFileLines: DEFAULT_CONFIG.maxFileLines,
        maxFunctionLines: DEFAULT_CONFIG.maxFunctionLines,
        analyzers: {
          deadcode: { enabled: true },
          deps: { enabled: true },
          env: { enabled: true, files: ['.env'] },
          size: { enabled: true },
          complexity: { enabled: true },
        },
        reporters: ['terminal'],
      },
      null,
      2
    );
  }

  return `/** @type {import('surgeon-cli').UserConfig} */
export default {
  include: ['**/*.{ts,tsx,js,jsx}'],
  exclude: ['**/node_modules/**', '**/dist/**'],
  maxFileLines: 500,
  maxFunctionLines: 50,
  analyzers: {
    deadcode: { enabled: true },
    deps: { enabled: true },
    env: { enabled: true, files: ['.env'] },
    size: { enabled: true },
    complexity: { enabled: true },
  },
  reporters: ['terminal'],
};
`;
}
