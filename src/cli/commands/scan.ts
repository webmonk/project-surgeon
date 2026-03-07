import { Command } from 'commander';
import chalk from 'chalk';
import { join } from 'node:path';
import type { CliOptions, Severity, AnalysisResults } from '../../types/index.js';
import { loadConfig } from '../../core/config.js';
import { createContext } from '../../core/context.js';
import { logger, formatError, getExitCode } from '../../core/index.js';
import { runAnalyzers, analyzers as builtinAnalyzers } from '../../analyzers/index.js';
import { runReporters, reporters as builtinReporters } from '../../reporters/index.js';
import { getFileHashes, loadCache, saveCache } from '../../core/cache.js';
import { loadPlugins } from '../../core/plugins.js';

export function registerScanCommand(program: Command): void {
  program
    .command('scan')
    .description('Run all analyzers and report findings')
    .option('--cwd <path>', 'Working directory', process.cwd())
    .option('--config <path>', 'Path to config file')
    .option('--json', 'Output as JSON')
    .option('--quiet', 'Suppress progress output')
    .option('--verbose', 'Show debug output')
    .option('--parallel', 'Run analyzers in parallel', false)
    .option('--cache', 'Enable caching of results', false)
    .option('--no-cache', 'Disable caching')
    .option(
      '--fail-on <level>',
      'Exit with code 1 if findings at this level or above (error, warning, info)',
      'error'
    )
    .action(async (options: CliOptions & { failOn?: string; parallel?: boolean; cache?: boolean }) => {
      try {
        // Configure logger
        if (options.quiet) {
          logger.setQuiet(true);
        }
        if (options.verbose) {
          logger.setLevel('debug');
        }

        // Load config
        const config = await loadConfig(options);

        logger.info(chalk.bold(`surgeon v${getVersion()}`));
        logger.newline();
        logger.info(`Scanning ${chalk.cyan(config.rootDir)}...`);
        logger.newline();

        // Load plugins if configured
        if (config.plugins && config.plugins.length > 0) {
          logger.info('Loading plugins...');
          const loaded = await loadPlugins(config, config.plugins);

          // Register plugin analyzers
          for (const analyzer of loaded.analyzers) {
            builtinAnalyzers.push(analyzer);
          }

          // Register plugin reporters
          for (const reporter of loaded.reporters) {
            builtinReporters.push(reporter);
          }

          logger.newline();
        }

        // Create context and discover files
        const context = await createContext(config);
        logger.success(`Found ${context.files.length} files`);
        logger.newline();

        let results: AnalysisResults;
        const cacheDir = join(config.rootDir, config.outputDir, 'cache');

        // Check cache if enabled
        if (options.cache) {
          logger.debug('Checking cache...');
          const fileHashes = await getFileHashes(context.files);
          const cachedResults = await loadCache(cacheDir, fileHashes);

          if (cachedResults) {
            logger.success('Using cached results');
            results = cachedResults;
          } else {
            logger.info('Cache miss, running analysis...');
            results = await runAnalyzers(context, undefined, { parallel: options.parallel });

            // Save to cache
            await saveCache(cacheDir, fileHashes, results);
            logger.debug('Results cached');
          }
        } else {
          logger.info('Running analyzers...');
          results = await runAnalyzers(context, undefined, { parallel: options.parallel });
        }

        // Run reporters
        await runReporters(results, config, { json: options.json });

        // Determine exit code
        const failOn = (options.failOn ?? 'error') as Severity;
        const shouldFail = shouldFailOnResults(results, failOn);

        process.exit(shouldFail ? 1 : 0);
      } catch (error) {
        logger.error(formatError(error));
        process.exit(getExitCode(error));
      }
    });
}

function getVersion(): string {
  return '0.1.0';
}

function shouldFailOnResults(
  results: { hasErrors: boolean; hasWarnings: boolean; totalFindings: number },
  failOn: Severity
): boolean {
  switch (failOn) {
    case 'error':
      return results.hasErrors;
    case 'warning':
      return results.hasErrors || results.hasWarnings;
    case 'info':
      return results.totalFindings > 0;
    default:
      return results.hasErrors;
  }
}
