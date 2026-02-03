export {
  normalizePath,
  getExtension,
  getBasename,
  getDirname,
  isWithinDirectory,
  resolveModulePath,
  getPossiblePaths,
} from './path.js';

export {
  formatPath,
  formatLocation,
  formatDuration,
  formatNumber,
  formatCount,
  getSeverityColor,
  getSeverityIcon,
  padRight,
  padLeft,
  indent,
  truncate,
} from './format.js';

export {
  createProject,
  addFilesToProject,
  extractImports,
  extractExports,
  extractFunctions,
  resolveImportPath,
} from './ast.js';

export type { ImportInfo, ExportInfo, FunctionInfo } from './ast.js';

export {
  parseIgnoreDirectives,
  parseIgnoreDirectivesFromFile,
  isLineIgnored,
  isFileIgnored,
  getIgnoreDirectives,
  clearIgnoreCache,
} from './ignore.js';

export type { IgnoreDirectives } from './ignore.js';
