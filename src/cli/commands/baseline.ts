import { Command } from 'commander';
import chalk from 'chalk';
import { join } from 'node:path';
import { loadConfig } from '../../core/config.js';
import { createContext } from '../../core/context.js';
import { runAnalyzers } from '../../analyzers/index.js';
import { terminalReporter } from '../../reporters/terminal.reporter.js';
import { logger } from '../../core/logger.js';
import {
  saveBaseline,
  loadBaseline,
  compareWithBaseline,
  filterNewFindings,
} from '../../core/baseline.js';

export const baselineCommand = new Command('baseline')
  .description('Manage analysis baselines for tracking new issues')
  .addCommand(
    new Command('save')
      .description('Save current analysis results as baseline')
      .option('--cwd <path>', 'Working directory')
      .option('--config <path>', 'Path to config file')
      .action(async (options) => {
        const config = await loadConfig({
          cwd: options.cwd,
          config: options.config,
        });

        console.log(chalk.cyan('Creating baseline...\n'));

        const context = await createContext(config);
        const results = await runAnalyzers(context);

        logger.stopSpinner();

        const outputDir = join(config.rootDir, config.outputDir);
        const baselinePath = await saveBaseline(results, outputDir);

        console.log(chalk.green(`\n✓ Baseline saved to ${baselinePath}`));
        console.log(chalk.gray(`  ${results.totalFindings} issue(s) recorded`));
      })
  )
  .addCommand(
    new Command('check')
      .description('Check for new issues compared to baseline')
      .option('--cwd <path>', 'Working directory')
      .option('--config <path>', 'Path to config file')
      .option('--json', 'Output as JSON')
      .option('--fail-on-new', 'Exit with error if new issues are found', false)
      .action(async (options) => {
        const config = await loadConfig({
          cwd: options.cwd,
          config: options.config,
        });

        const outputDir = join(config.rootDir, config.outputDir);
        const baseline = await loadBaseline(outputDir);

        if (!baseline) {
          console.error(chalk.red('No baseline found. Run "surgeon baseline save" first.'));
          process.exit(2);
        }

        console.log(chalk.cyan('Checking against baseline...\n'));
        console.log(chalk.gray(`Baseline created: ${new Date(baseline.createdAt).toLocaleString()}`));
        console.log(chalk.gray(`Known issues: ${baseline.fingerprints.length}\n`));

        const context = await createContext(config);
        const results = await runAnalyzers(context);

        logger.stopSpinner();

        const comparison = compareWithBaseline(results, baseline);

        if (options.json) {
          console.log(JSON.stringify({
            newIssues: comparison.newCount,
            fixedIssues: comparison.fixedCount,
            unchangedIssues: comparison.unchangedFindings.length,
            newFindings: comparison.newFindings,
            fixedFindings: comparison.fixedFindings,
          }, null, 2));
          return;
        }

        // Show summary
        console.log('\n' + chalk.bold('Baseline Comparison'));
        console.log(chalk.gray('─'.repeat(40)));

        if (comparison.fixedCount > 0) {
          console.log(chalk.green(`✓ ${comparison.fixedCount} issue(s) fixed since baseline`));
        }

        if (comparison.newCount > 0) {
          console.log(chalk.red(`✗ ${comparison.newCount} new issue(s) introduced`));
        }

        console.log(chalk.gray(`○ ${comparison.unchangedFindings.length} issue(s) unchanged`));

        // Show new issues in detail
        if (comparison.newCount > 0) {
          console.log('\n' + chalk.bold.red('New Issues:'));

          const filteredResults = filterNewFindings(results, baseline);
          await terminalReporter.generate(filteredResults, config);

          if (options.failOnNew) {
            process.exit(1);
          }
        } else {
          console.log(chalk.green('\n✓ No new issues introduced!'));
        }

        // Show fixed issues summary
        if (comparison.fixedCount > 0) {
          console.log('\n' + chalk.bold.green('Fixed Issues:'));
          comparison.fixedFindings.slice(0, 5).forEach((f) => {
            console.log(chalk.gray(`  ✓ ${f.type}: ${f.message.substring(0, 60)}...`));
          });
          if (comparison.fixedCount > 5) {
            console.log(chalk.gray(`  ... and ${comparison.fixedCount - 5} more`));
          }
        }
      })
  )
  .addCommand(
    new Command('diff')
      .description('Show detailed diff between current state and baseline')
      .option('--cwd <path>', 'Working directory')
      .option('--config <path>', 'Path to config file')
      .action(async (options) => {
        const config = await loadConfig({
          cwd: options.cwd,
          config: options.config,
        });

        const outputDir = join(config.rootDir, config.outputDir);
        const baseline = await loadBaseline(outputDir);

        if (!baseline) {
          console.error(chalk.red('No baseline found. Run "surgeon baseline save" first.'));
          process.exit(2);
        }

        const context = await createContext(config);
        const results = await runAnalyzers(context);

        logger.stopSpinner();

        const comparison = compareWithBaseline(results, baseline);

        console.log('\n' + chalk.bold('Analysis Diff'));
        console.log(chalk.gray(`Baseline: ${new Date(baseline.createdAt).toLocaleString()}`));
        console.log(chalk.gray(`Current:  ${new Date().toLocaleString()}`));
        console.log(chalk.gray('─'.repeat(50)));

        // New issues (additions)
        if (comparison.newCount > 0) {
          console.log(chalk.red.bold(`\n+ ${comparison.newCount} NEW ISSUES`));
          for (const finding of comparison.newFindings) {
            const location = finding.line ? `${finding.file}:${finding.line}` : finding.file;
            console.log(chalk.red(`  + [${finding.type}] ${finding.message}`));
            console.log(chalk.gray(`    ${location}`));
          }
        }

        // Fixed issues (removals)
        if (comparison.fixedCount > 0) {
          console.log(chalk.green.bold(`\n- ${comparison.fixedCount} FIXED ISSUES`));
          for (const finding of comparison.fixedFindings) {
            const location = finding.line ? `${finding.file}:${finding.line}` : finding.file;
            console.log(chalk.green(`  - [${finding.type}] ${finding.message}`));
            console.log(chalk.gray(`    ${location}`));
          }
        }

        // Summary
        const delta = comparison.newCount - comparison.fixedCount;
        console.log(chalk.gray('\n' + '─'.repeat(50)));
        if (delta > 0) {
          console.log(chalk.red(`Net change: +${delta} issues`));
        } else if (delta < 0) {
          console.log(chalk.green(`Net change: ${delta} issues`));
        } else {
          console.log(chalk.gray('Net change: 0 issues'));
        }
      })
  )
  .addCommand(
    new Command('clear')
      .description('Remove the baseline file')
      .option('--cwd <path>', 'Working directory')
      .option('--config <path>', 'Path to config file')
      .action(async (options) => {
        const config = await loadConfig({
          cwd: options.cwd,
          config: options.config,
        });

        const { unlink } = await import('node:fs/promises');
        const baselinePath = join(config.rootDir, config.outputDir, 'baseline.json');

        try {
          await unlink(baselinePath);
          console.log(chalk.green('✓ Baseline removed'));
        } catch {
          console.log(chalk.yellow('No baseline file to remove'));
        }
      })
  );
