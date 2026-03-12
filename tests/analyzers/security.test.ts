import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { writeFile, mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { securityAnalyzer } from '../../src/analyzers/security.analyzer.js';
import { createTestContext } from '../../src/core/context.js';

describe('security analyzer', () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = join(tmpdir(), `surgeon-test-security-${Date.now()}`);
    await mkdir(tempDir, { recursive: true });
  });

  afterEach(async () => {
    await rm(tempDir, { recursive: true, force: true });
  });

  it('detects hardcoded API keys', async () => {
    const file = join(tempDir, 'config.ts');
    await writeFile(
      file,
      `
      const API_KEY = 'sk_live_abcd1234567890';
      const config = { apiKey: API_KEY };
      export default config;
      `
    );

    const context = createTestContext(
      {
        rootDir: tempDir,
        analyzers: {
          deadcode: { enabled: false },
          deps: { enabled: false },
          env: { enabled: false, files: [] },
          size: { enabled: false },
          complexity: { enabled: false },
          naming: { enabled: false },
          security: { enabled: true },
          imports: { enabled: false },
          a11y: { enabled: false },
        },
      },
      [file]
    );

    const result = await securityAnalyzer.analyze(context);

    expect(result.findings.length).toBeGreaterThan(0);
    expect(result.findings.some((f) => f.type.startsWith('security-'))).toBe(true);
  });

  it('detects eval usage', async () => {
    const file = join(tempDir, 'dangerous.ts');
    await writeFile(
      file,
      `
      export function runCode(code: string) {
        return eval(code);
      }
      `
    );

    const context = createTestContext(
      {
        rootDir: tempDir,
        analyzers: {
          deadcode: { enabled: false },
          deps: { enabled: false },
          env: { enabled: false, files: [] },
          size: { enabled: false },
          complexity: { enabled: false },
          naming: { enabled: false },
          security: { enabled: true },
          imports: { enabled: false },
          a11y: { enabled: false },
        },
      },
      [file]
    );

    const result = await securityAnalyzer.analyze(context);

    expect(result.findings.length).toBeGreaterThan(0);
    expect(result.findings.some((f) => f.type === 'security-eval-usage')).toBe(true);
  });

  it('does not flag safe code', async () => {
    const file = join(tempDir, 'safe.ts');
    await writeFile(
      file,
      `
      export function add(a: number, b: number): number {
        return a + b;
      }

      export function greet(name: string): string {
        return \`Hello, \${name}!\`;
      }
      `
    );

    const context = createTestContext(
      {
        rootDir: tempDir,
        analyzers: {
          deadcode: { enabled: false },
          deps: { enabled: false },
          env: { enabled: false, files: [] },
          size: { enabled: false },
          complexity: { enabled: false },
          naming: { enabled: false },
          security: { enabled: true },
          imports: { enabled: false },
          a11y: { enabled: false },
        },
      },
      [file]
    );

    const result = await securityAnalyzer.analyze(context);

    expect(result.findings).toHaveLength(0);
  });

  it('detects SQL injection patterns', async () => {
    const file = join(tempDir, 'query.ts');
    await writeFile(
      file,
      `
      export function getUser(id: string) {
        const query = "SELECT * FROM users WHERE id = '" + id + "'";
        return query;
      }
      `
    );

    const context = createTestContext(
      {
        rootDir: tempDir,
        analyzers: {
          deadcode: { enabled: false },
          deps: { enabled: false },
          env: { enabled: false, files: [] },
          size: { enabled: false },
          complexity: { enabled: false },
          naming: { enabled: false },
          security: { enabled: true },
          imports: { enabled: false },
          a11y: { enabled: false },
        },
      },
      [file]
    );

    const result = await securityAnalyzer.analyze(context);

    expect(result.findings.some((f) => f.type === 'security-sql-concat')).toBe(true);
  });
});
