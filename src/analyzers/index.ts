import type { Analyzer, AnalysisContext, AnalysisResults, AnalyzerResult } from '../types/index.js';
import { deadcodeAnalyzer } from './deadcode.analyzer.js';
import { depsAnalyzer } from './deps.analyzer.js';
import { envAnalyzer } from './env.analyzer.js';
import { sizeAnalyzer } from './size.analyzer.js';
import { complexityAnalyzer } from './complexity.analyzer.js';
import { namingAnalyzer } from './naming.analyzer.js';
import { securityAnalyzer } from './security.analyzer.js';
import { importsAnalyzer } from './imports.analyzer.js';
import { a11yAnalyzer } from './a11y.analyzer.js';
import { logger } from '../core/logger.js';

/**
 * All available analyzers
 */
export const analyzers: Analyzer[] = [
  deadcodeAnalyzer,
  depsAnalyzer,
  envAnalyzer,
  sizeAnalyzer,
  complexityAnalyzer,
  namingAnalyzer,
  securityAnalyzer,
  importsAnalyzer,
  a11yAnalyzer,
];

/**
 * Get an analyzer by name
 */
export function getAnalyzer(name: string): Analyzer | undefined {
  return analyzers.find((a) => a.name === name);
}

export interface RunOptions {
  parallel?: boolean;
}

/**
 * Run all enabled analyzers
 */
export async function runAnalyzers(
  context: AnalysisContext,
  analyzerNames?: string[],
  options: RunOptions = {}
): Promise<AnalysisResults> {
  const startTime = Date.now();

  const analyzersToRun = (analyzerNames
    ? analyzers.filter((a) => analyzerNames.includes(a.name))
    : analyzers
  ).filter((analyzer) => {
    const analyzerConfig =
      context.config.analyzers[analyzer.name as keyof typeof context.config.analyzers];
    return !analyzerConfig || !('enabled' in analyzerConfig) || analyzerConfig.enabled;
  });

  let results: AnalyzerResult[];

  if (options.parallel) {
    // Run analyzers in parallel
    logger.info('Running analyzers in parallel...');

    const promises = analyzersToRun.map(async (analyzer) => {
      try {
        const result = await analyzer.analyze(context);
        return { success: true, result, analyzer };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return { success: false, error: message, analyzer };
      }
    });

    const outcomes = await Promise.all(promises);

    results = [];
    for (const outcome of outcomes) {
      if (outcome.success && outcome.result) {
        const findingCount = outcome.result.findings.length;
        const message =
          findingCount > 0
            ? `${outcome.analyzer.name}: Found ${findingCount} issue${findingCount === 1 ? '' : 's'}`
            : `${outcome.analyzer.name}: No issues found`;
        logger.success(message);
        results.push(outcome.result);
      } else {
        logger.error(`${outcome.analyzer.name}: ${outcome.error}`);
      }
    }
  } else {
    // Run analyzers sequentially
    results = [];

    for (const analyzer of analyzersToRun) {
      logger.startSpinner(`Running ${analyzer.name}...`);

      try {
        const result = await analyzer.analyze(context);
        results.push(result);

        const findingCount = result.findings.length;
        const message =
          findingCount > 0
            ? `${analyzer.name}: Found ${findingCount} issue${findingCount === 1 ? '' : 's'}`
            : `${analyzer.name}: No issues found`;

        logger.succeedSpinner(message);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        logger.failSpinner(`${analyzer.name}: ${message}`);
      }
    }
  }

  const allFindings = results.flatMap((r) => r.findings);

  return {
    results,
    hasErrors: allFindings.some((f) => f.severity === 'error'),
    hasWarnings: allFindings.some((f) => f.severity === 'warning'),
    totalFindings: allFindings.length,
    timestamp: new Date().toISOString(),
    duration: Date.now() - startTime,
  };
}

/**
 * Run a single analyzer by name
 */
export async function runAnalyzer(
  context: AnalysisContext,
  name: string
): Promise<AnalyzerResult | null> {
  const analyzer = getAnalyzer(name);
  if (!analyzer) {
    return null;
  }

  return analyzer.analyze(context);
}

export { deadcodeAnalyzer } from './deadcode.analyzer.js';
export { depsAnalyzer } from './deps.analyzer.js';
export { envAnalyzer } from './env.analyzer.js';
export { sizeAnalyzer } from './size.analyzer.js';
export { complexityAnalyzer } from './complexity.analyzer.js';
export { namingAnalyzer } from './naming.analyzer.js';
export { securityAnalyzer } from './security.analyzer.js';
export { importsAnalyzer } from './imports.analyzer.js';
export { a11yAnalyzer } from './a11y.analyzer.js';
