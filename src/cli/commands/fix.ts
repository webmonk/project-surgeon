import { Command } from 'commander';
import chalk from 'chalk';
import { join } from 'node:path';
import { loadConfig } from '../../core/config.js';
import { createContext } from '../../core/context.js';
import { runAnalyzers } from '../../analyzers/index.js';
import { applyFixes } from '../../core/fixer.js';
import { logger } from '../../core/logger.js';

export const fixCommand = new Command('fix')
  .description('Automatically fix issues (remove dead code)')
  .option('--cwd <path>', 'Working directory')
  .option('--config <path>', 'Path to config file')
  .option('--dry-run', 'Show what would be fixed without making changes', false)
  .option('--backup', 'Create backups before modifying files', false)
  .option('--types <list>', 'Comma-separated list of fix types (dead-file,unused-export)', 'dead-file,unused-export')
  .option('--yes', 'Skip confirmation prompt', false)
  .action(async (options) => {
    const config = await loadConfig({
      cwd: options.cwd,
      config: options.config,
    });

    const allowedTypes = options.types.split(',').map((t: string) => t.trim());

    console.log(chalk.cyan('Analyzing codebase for fixable issues...\n'));

    // Run deadcode analyzer to find issues
    const context = await createContext(config);
    const results = await runAnalyzers(context, ['deadcode']);

    logger.stopSpinner();

    // Filter to only fixable issues
    const fixableFindings = results.results
      .flatMap((r) => r.findings)
      .filter((f) => allowedTypes.includes(f.type));

    if (fixableFindings.length === 0) {
      console.log(chalk.green('No fixable issues found.'));
      return;
    }

    // Show what will be fixed
    console.log(chalk.bold(`Found ${fixableFindings.length} fixable issue(s):\n`));

    const deadFiles = fixableFindings.filter((f) => f.type === 'dead-file');
    const unusedExports = fixableFindings.filter((f) => f.type === 'unused-export');

    if (deadFiles.length > 0) {
      console.log(chalk.red(`  ${deadFiles.length} dead file(s) to delete:`));
      deadFiles.slice(0, 5).forEach((f) => {
        console.log(chalk.gray(`    - ${f.file}`));
      });
      if (deadFiles.length > 5) {
        console.log(chalk.gray(`    ... and ${deadFiles.length - 5} more`));
      }
      console.log();
    }

    if (unusedExports.length > 0) {
      console.log(chalk.yellow(`  ${unusedExports.length} unused export(s) to remove:`));

      // Group by file
      const byFile = new Map<string, typeof unusedExports>();
      for (const f of unusedExports) {
        if (!byFile.has(f.file)) {
          byFile.set(f.file, []);
        }
        byFile.get(f.file)!.push(f);
      }

      let shown = 0;
      for (const [file, findings] of byFile) {
        if (shown >= 5) break;
        const names = findings.map((f) => f.metadata?.exportName).join(', ');
        console.log(chalk.gray(`    - ${file}: ${names}`));
        shown++;
      }
      if (byFile.size > 5) {
        console.log(chalk.gray(`    ... and ${byFile.size - 5} more files`));
      }
      console.log();
    }

    if (options.dryRun) {
      console.log(chalk.cyan('Dry run mode - no changes will be made\n'));
    }

    // Confirm unless --yes flag
    if (!options.yes && !options.dryRun) {
      const readline = await import('node:readline');
      const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout,
      });

      const answer = await new Promise<string>((resolve) => {
        rl.question(chalk.yellow('Proceed with fixes? [y/N] '), resolve);
      });
      rl.close();

      if (answer.toLowerCase() !== 'y') {
        console.log(chalk.gray('Aborted.'));
        return;
      }
      console.log();
    }

    // Apply fixes
    const backupDir = options.backup
      ? join(config.rootDir, config.outputDir, 'backups', new Date().toISOString().replace(/[:.]/g, '-'))
      : undefined;

    const fixResults = await applyFixes(results, {
      dryRun: options.dryRun,
      backupDir,
    });

    // Show results
    console.log(chalk.bold('Fix Results:\n'));

    const successful = fixResults.filter((r) => r.fixed);
    const failed = fixResults.filter((r) => !r.fixed && r.action !== 'skipped');
    const skipped = fixResults.filter((r) => r.action === 'skipped');

    for (const result of successful) {
      const icon = result.action === 'deleted-file' ? '🗑️' : '✂️';
      console.log(chalk.green(`  ${icon} ${result.details}`));
    }

    for (const result of failed) {
      console.log(chalk.red(`  ✗ ${result.file}: ${result.details}`));
    }

    for (const result of skipped) {
      console.log(chalk.gray(`  ○ Skipped: ${result.file} - ${result.details}`));
    }

    console.log();

    // Summary
    if (options.dryRun) {
      console.log(chalk.cyan(`Would fix ${fixResults.length} issue(s) (dry run)`));
    } else {
      console.log(chalk.green(`✓ Fixed ${successful.length} issue(s)`));
      if (failed.length > 0) {
        console.log(chalk.red(`✗ Failed to fix ${failed.length} issue(s)`));
      }
      if (backupDir) {
        console.log(chalk.gray(`Backups saved to: ${backupDir}`));
      }
    }
  });
