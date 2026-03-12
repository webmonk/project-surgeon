import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { writeFile, mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { complexityAnalyzer } from '../../src/analyzers/complexity.analyzer.js';
import { createTestContext } from '../../src/core/context.js';

describe('complexity analyzer', () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = join(tmpdir(), `surgeon-test-complexity-${Date.now()}`);
    await mkdir(tempDir, { recursive: true });
  });

  afterEach(async () => {
    await rm(tempDir, { recursive: true, force: true });
  });

  it('detects high cyclomatic complexity', async () => {
    const file = join(tempDir, 'complex.ts');
    await writeFile(
      file,
      `
      export function complexFunction(a: number) {
        if (a > 0) {
          if (a > 10) {
            if (a > 20) {
              return 'high';
            } else if (a > 15) {
              return 'medium-high';
            }
          } else if (a > 5) {
            return 'medium';
          }
        } else if (a < 0) {
          if (a < -10) {
            return 'low';
          }
        } else {
          return 'zero';
        }
        return 'default';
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
          complexity: { enabled: true, maxCyclomaticComplexity: 5, maxCognitiveComplexity: 10 },
          naming: { enabled: false },
          security: { enabled: false },
          imports: { enabled: false },
          a11y: { enabled: false },
        },
      },
      [file]
    );

    const result = await complexityAnalyzer.analyze(context);

    expect(result.findings.length).toBeGreaterThan(0);
    expect(result.findings.some((f) => f.type === 'high-cyclomatic-complexity')).toBe(true);
  });

  it('ignores simple functions', async () => {
    const file = join(tempDir, 'simple.ts');
    await writeFile(
      file,
      `
      export function simpleFunction(a: number): number {
        return a + 1;
      }

      export function anotherSimple(x: string): string {
        return x.toUpperCase();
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
          complexity: { enabled: true, maxCyclomaticComplexity: 10, maxCognitiveComplexity: 15 },
          naming: { enabled: false },
          security: { enabled: false },
          imports: { enabled: false },
          a11y: { enabled: false },
        },
      },
      [file]
    );

    const result = await complexityAnalyzer.analyze(context);

    expect(result.findings).toHaveLength(0);
  });

  it('detects cognitive complexity from nested conditions', async () => {
    const file = join(tempDir, 'nested.ts');
    await writeFile(
      file,
      `
      export function deeplyNested(a: number, b: number, c: number) {
        if (a > 0) {
          if (b > 0) {
            if (c > 0) {
              if (a > b) {
                if (b > c) {
                  return 'abc';
                }
              }
            }
          }
        }
        return 'default';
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
          complexity: { enabled: true, maxCyclomaticComplexity: 20, maxCognitiveComplexity: 5 },
          naming: { enabled: false },
          security: { enabled: false },
          imports: { enabled: false },
          a11y: { enabled: false },
        },
      },
      [file]
    );

    const result = await complexityAnalyzer.analyze(context);

    expect(result.findings.some((f) => f.type === 'high-cognitive-complexity')).toBe(true);
  });
});
