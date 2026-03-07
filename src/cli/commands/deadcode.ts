import { Command } from 'commander';
import chalk from 'chalk';
import type { CliOptions } from '../../types/index.js';
import { loadConfig } from '../../core/config.js';
import { createContext } from '../../core/context.js';
import { logger, formatError, getExitCode } from '../../core/index.js';
import { deadcodeAnalyzer } from '../../analyzers/index.js';
import { terminalReporter } from '../../reporters/index.js';
import { printJsonResults } from '../../reporters/json.reporter.js';

export function registerDeadcodeCommand(program: Command): void {
  program
    .command('deadcode')
    .description('Find unused files and exports')
    .option('--cwd <path>', 'Working directory', process.cwd())
    .option('--config <path>', 'Path to config file')
    .option('--json', 'Output as JSON')
    .option('--quiet', 'Suppress progress output')
    .option('--exports-only', 'Only check exports, skip file analysis')
    .option('--files-only', 'Only check files, skip export analysis')
    .action(async (options: CliOptions & { exportsOnly?: boolean; filesOnly?: boolean }) => {
      try {
        if (options.quiet) {
          logger.setQuiet(true);
        }

        const config = await loadConfig(options);

        logger.info(chalk.bold('surgeon deadcode'));
        logger.newline();

        const context = await createContext(config);
        logger.info(`Analyzing ${context.files.length} files...`);
        logger.newline();

        logger.startSpinner('Finding dead code...');

        const result = await deadcodeAnalyzer.analyze(context);

        logger.succeedSpinner(`Analysis complete`);
        logger.newline();

        // Filter findings based on options
        let findings = result.findings;
        if (options.exportsOnly) {
          findings = findings.filter((f) => f.type === 'unused-export');
        }
        if (options.filesOnly) {
          findings = findings.filter((f) => f.type === 'dead-file');
        }

        const filteredResult = { ...result, findings };
        const results = {
          results: [filteredResult],
          hasErrors: false,
          hasWarnings: findings.length > 0,
          totalFindings: findings.length,
          timestamp: new Date().toISOString(),
          duration: result.duration,
        };

        if (options.json) {
          printJsonResults(results);
        } else {
          await terminalReporter.generate(results, config);
        }

        process.exit(findings.length > 0 ? 1 : 0);
      } catch (error) {
        logger.error(formatError(error));
        process.exit(getExitCode(error));
      }
    });
}
