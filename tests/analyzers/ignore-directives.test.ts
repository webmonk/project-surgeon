import { describe, it, expect, beforeEach } from 'vitest';
import { resolve } from 'node:path';
import { deadcodeAnalyzer } from '../../src/analyzers/deadcode.analyzer.js';
import { createContext } from '../../src/core/context.js';
import { loadConfig } from '../../src/core/config.js';
import { clearIgnoreCache } from '../../src/utils/ignore.js';

const FIXTURES_DIR = resolve(__dirname, '../fixtures');

describe('ignore directives', () => {
  beforeEach(() => {
    // Clear cache between tests
    clearIgnoreCache();
  });

  describe('deadcode analyzer', () => {
    it('should respect surgeon-ignore-next-line directive', async () => {
      const config = await loadConfig({
        cwd: resolve(FIXTURES_DIR, 'with-ignores'),
      });

      const context = await createContext(config);
      const result = await deadcodeAnalyzer.analyze(context);

      // intentionallyUnused should be ignored
      const unusedExports = result.findings.filter((f) => f.type === 'unused-export');
      const exportNames = unusedExports.map((f) => f.metadata?.exportName);

      expect(exportNames).not.toContain('intentionallyUnused');
      expect(exportNames).toContain('actuallyUnused');
    });

    it('should respect surgeon-ignore-file directive', async () => {
      const config = await loadConfig({
        cwd: resolve(FIXTURES_DIR, 'with-ignores'),
      });

      const context = await createContext(config);
      const result = await deadcodeAnalyzer.analyze(context);

      // ignored-file.ts exports should not appear in findings
      const unusedExports = result.findings.filter((f) => f.type === 'unused-export');
      const exportNames = unusedExports.map((f) => f.metadata?.exportName);

      expect(exportNames).not.toContain('notFlagged1');
      expect(exportNames).not.toContain('notFlagged2');
    });

    it('should not ignore files when directive targets different analyzer', async () => {
      const config = await loadConfig({
        cwd: resolve(FIXTURES_DIR, 'with-ignores'),
      });

      const context = await createContext(config);
      const result = await deadcodeAnalyzer.analyze(context);

      // actuallyUnused should still be flagged (no ignore directive)
      const unusedExports = result.findings.filter((f) => f.type === 'unused-export');
      const exportNames = unusedExports.map((f) => f.metadata?.exportName);

      expect(exportNames).toContain('actuallyUnused');
    });
  });
});
