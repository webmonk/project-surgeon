import type { Reporter, AnalysisResults, SurgeonConfig, ReporterType } from '../types/index.js';
import { terminalReporter } from './terminal.reporter.js';
import { markdownReporter } from './markdown.reporter.js';
import { jsonReporter, printJsonResults } from './json.reporter.js';
import { htmlReporter } from './html.reporter.js';

/**
 * All available reporters
 */
export const reporters: Reporter[] = [terminalReporter, markdownReporter, jsonReporter, htmlReporter];

/**
 * Get a reporter by name or format
 */
export function getReporter(nameOrFormat: string): Reporter | undefined {
  return reporters.find((r) => r.name === nameOrFormat || r.format === nameOrFormat);
}

/**
 * Run all configured reporters
 */
export async function runReporters(
  results: AnalysisResults,
  config: SurgeonConfig,
  options: { json?: boolean } = {}
): Promise<void> {
  // If --json flag is set, only output JSON to stdout
  if (options.json) {
    printJsonResults(results);
    return;
  }

  for (const reporterType of config.reporters) {
    const reporter = getReporter(reporterType);
    if (reporter) {
      await reporter.generate(results, config);
    }
  }
}

/**
 * Run a specific reporter
 */
export async function runReporter(
  results: AnalysisResults,
  config: SurgeonConfig,
  reporterType: ReporterType
): Promise<void> {
  const reporter = getReporter(reporterType);
  if (reporter) {
    await reporter.generate(results, config);
  }
}

export { terminalReporter } from './terminal.reporter.js';
export { markdownReporter } from './markdown.reporter.js';
export { jsonReporter, printJsonResults } from './json.reporter.js';
export { htmlReporter } from './html.reporter.js';
