import { Command } from 'commander';
import { readFile, access } from 'node:fs/promises';
import { join } from 'node:path';
import chalk from 'chalk';
import type { CliOptions, AnalysisResults, ReporterType } from '../../types/index.js';
import { loadConfig } from '../../core/config.js';
import { createContext } from '../../core/context.js';
import { logger, formatError, getExitCode } from '../../core/index.js';
import { runAnalyzers } from '../../analyzers/index.js';
import { runReporter } from '../../reporters/index.js';

export function registerReportCommand(program: Command): void {
  program
    .command('report')
    .description('Generate reports from analysis results')
    .argument('<format>', 'Output format (markdown, json, html)')
    .option('--cwd <path>', 'Working directory', process.cwd())
    .option('--config <path>', 'Path to config file')
    .option('--output <path>', 'Output file path')
    .option('--run', 'Run fresh scan before generating report')
    .action(async (format: string, options: CliOptions & { output?: string; run?: boolean }) => {
      try {
        // Validate format
        if (!['markdown', 'json', 'html'].includes(format)) {
          logger.error(`Invalid format: ${format}. Use "markdown", "json", or "html"`);
          process.exit(2);
        }

        const config = await loadConfig(options);

        // Override output path if specified
        if (options.output) {
          config.outputDir = options.output;
        }

        logger.info(chalk.bold('surgeon report'));
        logger.newline();

        let results: AnalysisResults;

        if (options.run) {
          // Run fresh analysis
          logger.info('Running fresh analysis...');
          const context = await createContext(config);
          results = await runAnalyzers(context);
        } else {
          // Try to load cached results
          const cachedPath = join(config.rootDir, config.outputDir, 'report.json');

          try {
            await access(cachedPath);
            const content = await readFile(cachedPath, 'utf-8');
            results = JSON.parse(content) as AnalysisResults;
            logger.info(`Using cached results from ${cachedPath}`);
          } catch {
            logger.error('No cached results found. Run "surgeon scan" first or use --run flag.');
            process.exit(1);
          }
        }

        logger.newline();
        logger.startSpinner(`Generating ${format} report...`);

        await runReporter(results, config, format as ReporterType);

        logger.succeedSpinner(`Report generated`);

        process.exit(0);
      } catch (error) {
        logger.error(formatError(error));
        process.exit(getExitCode(error));
      }
    });
}
