import type { SurgeonConfig } from './config.js';
import type { Finding } from './findings.js';

/**
 * Context passed to each analyzer
 */
export interface AnalysisContext {
  /** Resolved configuration */
  config: SurgeonConfig;

  /** List of files to analyze (already filtered by include/exclude) */
  files: string[];

  /** Absolute path to the project root */
  rootDir: string;

  /** Log a debug message */
  debug: (message: string) => void;

  /** Log an info message */
  info: (message: string) => void;

  /** Log a warning message */
  warn: (message: string) => void;
}

/**
 * Result from a single analyzer run
 */
export interface AnalyzerResult {
  /** Name of the analyzer that produced this result */
  analyzer: string;

  /** List of findings */
  findings: Finding[];

  /** Statistics about the analysis */
  stats: AnalyzerStats;

  /** Time taken in milliseconds */
  duration: number;
}

export interface AnalyzerStats {
  /** Number of files analyzed */
  filesAnalyzed: number;

  /** Additional analyzer-specific stats */
  [key: string]: number | string;
}

/**
 * Interface that all analyzers must implement
 */
export interface Analyzer {
  /** Unique name for this analyzer */
  name: string;

  /** Human-readable description */
  description: string;

  /**
   * Run the analysis
   * @param context Analysis context with config and file list
   * @returns Analysis results
   */
  analyze(context: AnalysisContext): Promise<AnalyzerResult>;
}

/**
 * Combined results from all analyzers
 */
export interface AnalysisResults {
  /** Results from each analyzer */
  results: AnalyzerResult[];

  /** Whether any findings have error severity */
  hasErrors: boolean;

  /** Whether any findings have warning severity */
  hasWarnings: boolean;

  /** Total number of findings */
  totalFindings: number;

  /** Timestamp of the analysis */
  timestamp: string;

  /** Total duration in milliseconds */
  duration: number;
}
