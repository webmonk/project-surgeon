export { loadConfig, generateConfigTemplate, DEFAULT_CONFIG } from './config.js';
export { createContext, createTestContext } from './context.js';
export {
  discoverFiles,
  getRelativePath,
  getAbsolutePath,
  filterByExtension,
} from './file-discovery.js';
export {
  SurgeonError,
  ConfigError,
  AnalysisError,
  FileSystemError,
  formatError,
  getExitCode,
} from './errors.js';
export { logger } from './logger.js';
export type { LogLevel } from './logger.js';
