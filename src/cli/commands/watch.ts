import { Command } from 'commander';
import chalk from 'chalk';
import ora from 'ora';
import { loadConfig } from '../../core/config.js';
import { createContext } from '../../core/context.js';
import { createWatcher } from '../../core/watcher.js';
import { runAnalyzers } from '../../analyzers/index.js';
import { terminalReporter } from '../../reporters/terminal.reporter.js';
import { logger } from '../../core/logger.js';
import { clearIgnoreCache } from '../../utils/ignore.js';

export const watchCommand = new Command('watch')
  .description('Watch for file changes and run analysis continuously')
  .option('--cwd <path>', 'Working directory')
  .option('--config <path>', 'Path to config file')
  .option('--analyzers <list>', 'Comma-separated list of analyzers to run', 'deadcode,deps,size')
  .option('--debounce <ms>', 'Debounce time in milliseconds', '500')
  .option('--clear', 'Clear screen between runs', false)
  .action(async (options) => {
    const config = await loadConfig({
      cwd: options.cwd,
      config: options.config,
    });

    const enabledAnalyzers = options.analyzers.split(',').map((a: string) => a.trim());
    const debounceMs = parseInt(options.debounce, 10);

    console.log(chalk.cyan('🔍 Surgeon Watch Mode'));
    console.log(chalk.gray(`Watching: ${config.rootDir}`));
    console.log(chalk.gray(`Analyzers: ${enabledAnalyzers.join(', ')}`));
    console.log(chalk.gray('Press Ctrl+C to stop\n'));

    const watcher = createWatcher({
      config,
      debounceMs,
    });

    let isRunning = false;
    let runQueued = false;

    async function runAnalysis(changedFiles?: string[]): Promise<void> {
      if (isRunning) {
        runQueued = true;
        return;
      }

      isRunning = true;

      if (options.clear) {
        console.clear();
      }

      if (changedFiles && changedFiles.length > 0) {
        console.log(chalk.yellow(`\n📝 Changes detected in ${changedFiles.length} file(s):`));
        changedFiles.slice(0, 5).forEach((f) => {
          console.log(chalk.gray(`   ${f.replace(config.rootDir + '/', '')}`));
        });
        if (changedFiles.length > 5) {
          console.log(chalk.gray(`   ... and ${changedFiles.length - 5} more`));
        }
      }

      const spinner = ora('Running analysis...').start();

      try {
        // Clear caches for fresh analysis
        clearIgnoreCache();

        const context = await createContext(config);
        const analysisResults = await runAnalyzers(context, enabledAnalyzers);

        spinner.stop();

        const totalFindings = analysisResults.totalFindings;

        console.log('');
        await terminalReporter.generate(analysisResults, config);

        const timestamp = new Date().toLocaleTimeString();
        if (totalFindings === 0) {
          console.log(chalk.green(`\n✓ No issues found [${timestamp}]`));
        } else {
          console.log(chalk.yellow(`\n⚠ ${totalFindings} issue(s) found [${timestamp}]`));
        }

        console.log(chalk.gray('\nWatching for changes...'));
      } catch (error) {
        spinner.fail('Analysis failed');
        logger.error(error instanceof Error ? error : new Error(String(error)));
      } finally {
        isRunning = false;

        if (runQueued) {
          runQueued = false;
          await runAnalysis();
        }
      }
    }

    watcher.on('ready', async () => {
      console.log(chalk.green('✓ Watcher ready'));
      console.log(chalk.gray('Running initial analysis...\n'));
      await runAnalysis();
    });

    watcher.on('change', async (files: string[]) => {
      await runAnalysis(files);
    });

    watcher.on('error', (error: Error) => {
      logger.error(error);
    });

    // Handle graceful shutdown
    process.on('SIGINT', async () => {
      console.log(chalk.gray('\n\nShutting down watcher...'));
      await watcher.stop();
      process.exit(0);
    });

    process.on('SIGTERM', async () => {
      await watcher.stop();
      process.exit(0);
    });

    watcher.start();
  });
