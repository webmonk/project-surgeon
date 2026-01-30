import type { SurgeonConfig, AnalysisContext } from '../types/index.js';
import { discoverFiles } from './file-discovery.js';
import { logger } from './logger.js';

/**
 * Create an analysis context with discovered files
 */
export async function createContext(config: SurgeonConfig): Promise<AnalysisContext> {
  const { files } = await discoverFiles(config);

  return {
    config,
    files,
    rootDir: config.rootDir,
    debug: (message: string) => logger.debug(message),
    info: (message: string) => logger.info(message),
    warn: (message: string) => logger.warn(message),
  };
}

/**
 * Create a context with a pre-defined file list (useful for testing)
 */
export function createTestContext(
  config: Partial<SurgeonConfig>,
  files: string[]
): AnalysisContext {
  const fullConfig: SurgeonConfig = {
    rootDir: process.cwd(),
    include: ['**/*.ts'],
    exclude: ['**/node_modules/**'],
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
    ...config,
  };

  return {
    config: fullConfig,
    files,
    rootDir: fullConfig.rootDir,
    debug: () => {},
    info: () => {},
    warn: () => {},
  };
}
