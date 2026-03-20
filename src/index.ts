// Main library exports for programmatic usage

// Types
export type {
  SurgeonConfig,
  UserConfig,
  CliOptions,
  Severity,
  ReporterType,
  Finding,
  FindingType,
  FindingMetadata,
  FileLocation,
  Analyzer,
  AnalyzerResult,
  AnalysisContext,
  AnalysisResults,
  Reporter,
  AnalyzerConfigs,
  DeadcodeConfig,
  DepsConfig,
  EnvConfig,
  SizeConfig,
  ComplexityConfig,
} from './types/index.js';

// Core
export { loadConfig, DEFAULT_CONFIG, generateConfigTemplate } from './core/config.js';
export { createContext, createTestContext } from './core/context.js';
export { discoverFiles, getRelativePath, getAbsolutePath } from './core/file-discovery.js';
export {
  SurgeonError,
  ConfigError,
  AnalysisError,
  FileSystemError,
  PluginError,
  GitError,
  TimeoutError,
  formatError,
  formatErrorPlain,
  getExitCode,
  ErrorMessages,
} from './core/errors.js';
export { logger } from './core/logger.js';
export { saveBaseline, loadBaseline, compareWithBaseline } from './core/baseline.js';
export { loadPlugins, generatePluginTemplate } from './core/plugins.js';
export { FileWatcher } from './core/watcher.js';

// Analyzers
export { analyzers, runAnalyzers, runAnalyzer, getAnalyzer } from './analyzers/index.js';
export { deadcodeAnalyzer } from './analyzers/deadcode.analyzer.js';
export { depsAnalyzer } from './analyzers/deps.analyzer.js';
export { envAnalyzer } from './analyzers/env.analyzer.js';
export { sizeAnalyzer } from './analyzers/size.analyzer.js';
export { complexityAnalyzer } from './analyzers/complexity.analyzer.js';
export { namingAnalyzer } from './analyzers/naming.analyzer.js';
export { securityAnalyzer } from './analyzers/security.analyzer.js';
export { importsAnalyzer } from './analyzers/imports.analyzer.js';
export { a11yAnalyzer } from './analyzers/a11y.analyzer.js';

// Reporters
export { reporters, runReporters, runReporter, getReporter } from './reporters/index.js';
export { terminalReporter } from './reporters/terminal.reporter.js';
export { markdownReporter } from './reporters/markdown.reporter.js';
export { jsonReporter } from './reporters/json.reporter.js';
export { htmlReporter } from './reporters/html.reporter.js';

// Utils
export {
  getChangedFilesSince,
  getUncommittedChanges,
  getDefaultBranch,
  isGitRepo,
} from './utils/git.js';
export {
  detectMonorepo,
  getPackageForFile,
  formatFilePathWithPackage,
} from './utils/monorepo.js';
export {
  getIgnoreDirectives,
  isFileIgnored,
  isLineIgnored,
} from './utils/ignore.js';
