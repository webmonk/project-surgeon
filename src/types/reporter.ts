import type { SurgeonConfig, ReporterType } from './config.js';
import type { AnalysisResults } from './analyzer.js';

/**
 * Interface that all reporters must implement
 */
export interface Reporter {
  /** Unique name for this reporter */
  name: string;

  /** Output format */
  format: ReporterType;

  /**
   * Generate the report
   * @param results Analysis results to report
   * @param config Configuration
   */
  generate(results: AnalysisResults, config: SurgeonConfig): Promise<void>;
}

/**
 * Options for report generation
 */
export interface ReportOptions {
  /** Output file path (for file-based reporters) */
  outputPath?: string;

  /** Whether to show verbose output */
  verbose?: boolean;

  /** Whether to suppress output */
  quiet?: boolean;
}
