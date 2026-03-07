import { Command } from 'commander';
import chalk from 'chalk';
import type { CliOptions } from '../../types/index.js';
import { loadConfig } from '../../core/config.js';
import { createContext } from '../../core/context.js';
import { logger, formatError, getExitCode } from '../../core/index.js';
import { depsAnalyzer } from '../../analyzers/index.js';
import { terminalReporter } from '../../reporters/index.js';
import { printJsonResults } from '../../reporters/json.reporter.js';

export function registerDepsCommand(program: Command): void {
  program
    .command('deps')
    .description('Analyze dependencies and detect circular imports')
    .option('--cwd <path>', 'Working directory', process.cwd())
    .option('--config <path>', 'Path to config file')
    .option('--json', 'Output as JSON')
    .option('--quiet', 'Suppress progress output')
    .option('--cycles-only', 'Only report circular dependencies')
    .action(async (options: CliOptions & { cyclesOnly?: boolean }) => {
      try {
        if (options.quiet) {
          logger.setQuiet(true);
        }

        const config = await loadConfig(options);

        logger.info(chalk.bold('surgeon deps'));
        logger.newline();

        const context = await createContext(config);

        logger.startSpinner('Building dependency graph...');

        const result = await depsAnalyzer.analyze(context);

        logger.succeedSpinner(`Analyzed ${result.stats['filesAnalyzed']} files`);
        logger.newline();

        // Filter to cycles only if requested
        let findings = result.findings;
        if (options.cyclesOnly) {
          findings = findings.filter((f) => f.type === 'circular-dependency');
        }

        const filteredResult = { ...result, findings };
        const results = {
          results: [filteredResult],
          hasErrors: findings.some((f) => f.severity === 'error'),
          hasWarnings: findings.some((f) => f.severity === 'warning'),
          totalFindings: findings.length,
          timestamp: new Date().toISOString(),
          duration: result.duration,
        };

        if (options.json) {
          printJsonResults(results);
        } else {
          // Print dependency stats
          if (!options.cyclesOnly) {
            logger.info(chalk.bold('Dependency Statistics'));
            logger.info(`  Total files:        ${result.stats['filesAnalyzed']}`);
            logger.info(`  Total imports:      ${result.stats['totalImports']}`);
            logger.info(`  Max depth:          ${result.stats['maxDepth']}`);
            logger.info(
              `  Most imported:      ${result.stats['mostImported']} (${result.stats['mostImportedCount']} dependents)`
            );
            logger.info(
              `  Most dependencies:  ${result.stats['mostDependencies']} (${result.stats['mostDependenciesCount']} imports)`
            );
            logger.newline();
          }

          await terminalReporter.generate(results, config);
        }

        const hasCycles = findings.some((f) => f.type === 'circular-dependency');
        process.exit(hasCycles ? 1 : 0);
      } catch (error) {
        logger.error(formatError(error));
        process.exit(getExitCode(error));
      }
    });
}
