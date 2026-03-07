import { Command } from 'commander';
import chalk from 'chalk';
import { loadConfig } from '../../core/config.js';
import { createContext } from '../../core/context.js';
import { runAnalyzers } from '../../analyzers/index.js';
import { terminalReporter } from '../../reporters/terminal.reporter.js';
import { logger } from '../../core/logger.js';
import {
  getChangedFilesSince,
  getUncommittedChanges,
  getDefaultBranch,
  isGitRepo,
} from '../../utils/git.js';

export const changedCommand = new Command('changed')
  .description('Analyze only files that have changed')
  .option('--cwd <path>', 'Working directory')
  .option('--config <path>', 'Path to config file')
  .option('--base <ref>', 'Base branch/commit to compare against')
  .option('--uncommitted', 'Only analyze uncommitted changes')
  .option('--json', 'Output as JSON')
  .option('--analyzers <list>', 'Comma-separated list of analyzers', 'deadcode,deps,size')
  .action(async (options) => {
    const config = await loadConfig({
      cwd: options.cwd,
      config: options.config,
    });

    if (!isGitRepo(config.rootDir)) {
      console.error(chalk.red('Error: Not a git repository'));
      process.exit(2);
    }

    let changedFiles: string[];

    if (options.uncommitted) {
      console.log(chalk.cyan('Analyzing uncommitted changes...\n'));
      const changes = await getUncommittedChanges(config.rootDir);
      changedFiles = changes
        .filter((c) => c.status !== 'deleted')
        .map((c) => c.path);
    } else {
      const base = options.base || await getDefaultBranch(config.rootDir);
      console.log(chalk.cyan(`Analyzing changes since ${chalk.bold(base)}...\n`));

      try {
        const changes = await getChangedFilesSince(config.rootDir, base);
        changedFiles = changes
          .filter((c) => c.status !== 'deleted')
          .map((c) => c.path);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.error(chalk.red(`Error: ${message}`));
        process.exit(2);
      }
    }

    // Filter to only include files that match our include patterns
    const relevantExtensions = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs'];
    changedFiles = changedFiles.filter((f) =>
      relevantExtensions.some((ext) => f.endsWith(ext))
    );

    if (changedFiles.length === 0) {
      console.log(chalk.green('No relevant files have changed.'));
      process.exit(0);
    }

    console.log(chalk.gray(`Found ${changedFiles.length} changed file(s):`));
    changedFiles.slice(0, 10).forEach((f) => {
      const relative = f.replace(config.rootDir + '/', '');
      console.log(chalk.gray(`  ${relative}`));
    });
    if (changedFiles.length > 10) {
      console.log(chalk.gray(`  ... and ${changedFiles.length - 10} more`));
    }
    console.log();

    // Create context with filtered file list
    const context = await createContext(config);

    // Override the files list with only changed files
    context.files = context.files.filter((f) => changedFiles.includes(f));

    if (context.files.length === 0) {
      console.log(chalk.green('No changed files match the include patterns.'));
      process.exit(0);
    }

    const enabledAnalyzers = options.analyzers.split(',').map((a: string) => a.trim());
    const results = await runAnalyzers(context, enabledAnalyzers);

    logger.stopSpinner();

    if (options.json) {
      console.log(JSON.stringify(results, null, 2));
    } else {
      await terminalReporter.generate(results, config);
    }

    if (results.hasErrors) {
      process.exit(1);
    }
  });
