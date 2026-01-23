export type {
  SurgeonConfig,
  AnalyzerConfigs,
  DeadcodeConfig,
  DepsConfig,
  EnvConfig,
  SizeConfig,
  ComplexityConfig,
  ReporterType,
  UserConfig,
  CliOptions,
  Severity,
} from './config.js';

export type { FindingType, Finding, FindingMetadata, FileLocation } from './findings.js';

export type {
  AnalysisContext,
  AnalyzerResult,
  AnalyzerStats,
  Analyzer,
  AnalysisResults,
} from './analyzer.js';

export type { Reporter, ReportOptions } from './reporter.js';

// Re-export plugin types
export type { SurgeonPlugin, LoadedPlugins } from '../core/plugins.js';
