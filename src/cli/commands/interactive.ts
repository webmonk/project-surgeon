import { Command } from 'commander';
import chalk from 'chalk';
import inquirer from 'inquirer';
import { loadConfig } from '../../core/config.js';
import { createContext } from '../../core/context.js';
import { runAnalyzers } from '../../analyzers/index.js';
import { applyFixes } from '../../core/fixer.js';
import { terminalReporter } from '../../reporters/terminal.reporter.js';
import { logger } from '../../core/logger.js';
import type { Finding, AnalysisResults } from '../../types/index.js';

export const interactiveCommand = new Command('interactive')
  .alias('i')
  .description('Interactive mode for reviewing and fixing issues')
  .option('--cwd <path>', 'Working directory')
  .option('--config <path>', 'Path to config file')
  .action(async (options) => {
    const config = await loadConfig({
      cwd: options.cwd,
      config: options.config,
    });

    console.log(chalk.cyan.bold('\n🔧 Surgeon Interactive Mode\n'));

    // Main menu loop
    let exit = false;
    while (!exit) {
      const { action } = await inquirer.prompt([
        {
          type: 'list',
          name: 'action',
          message: 'What would you like to do?',
          choices: [
            { name: '🔍 Run full analysis', value: 'analyze' },
            { name: '🧹 Find and fix dead code', value: 'deadcode' },
            { name: '🔄 Check circular dependencies', value: 'deps' },
            { name: '📏 Check file/function sizes', value: 'size' },
            { name: '🧮 Check code complexity', value: 'complexity' },
            { name: '🌍 Audit environment variables', value: 'env' },
            new inquirer.Separator(),
            { name: '📊 Generate report', value: 'report' },
            { name: '⚙️  Configure thresholds', value: 'configure' },
            new inquirer.Separator(),
            { name: '❌ Exit', value: 'exit' },
          ],
        },
      ]);

      switch (action) {
        case 'analyze':
          await runFullAnalysis(config);
          break;
        case 'deadcode':
          await runDeadcodeInteractive(config);
          break;
        case 'deps':
          await runDepsInteractive(config);
          break;
        case 'size':
          await runSizeInteractive(config);
          break;
        case 'complexity':
          await runComplexityInteractive(config);
          break;
        case 'env':
          await runEnvInteractive(config);
          break;
        case 'report':
          await generateReportInteractive(config);
          break;
        case 'configure':
          await configureThresholds(config);
          break;
        case 'exit':
          exit = true;
          console.log(chalk.gray('\nGoodbye!\n'));
          break;
      }
    }
  });

async function runFullAnalysis(config: any): Promise<void> {
  console.log(chalk.cyan('\nRunning full analysis...\n'));

  const context = await createContext(config);
  const results = await runAnalyzers(context);

  logger.stopSpinner();
  await terminalReporter.generate(results, config);

  await inquirer.prompt([
    {
      type: 'input',
      name: 'continue',
      message: 'Press Enter to continue...',
    },
  ]);
}

async function runDeadcodeInteractive(config: any): Promise<void> {
  console.log(chalk.cyan('\nAnalyzing for dead code...\n'));

  const context = await createContext(config);
  const results = await runAnalyzers(context, ['deadcode']);

  logger.stopSpinner();

  const findings = results.results.flatMap((r) => r.findings);

  if (findings.length === 0) {
    console.log(chalk.green('No dead code found!\n'));
    return;
  }

  // Group findings by type
  const deadFiles = findings.filter((f) => f.type === 'dead-file');
  const unusedExports = findings.filter((f) => f.type === 'unused-export');

  console.log(chalk.yellow(`Found ${findings.length} issues:\n`));
  console.log(`  ${deadFiles.length} dead files`);
  console.log(`  ${unusedExports.length} unused exports\n`);

  const { action } = await inquirer.prompt([
    {
      type: 'list',
      name: 'action',
      message: 'What would you like to do?',
      choices: [
        { name: 'View all issues', value: 'view' },
        { name: 'Fix all issues (with confirmation)', value: 'fix-all' },
        { name: 'Fix dead files only', value: 'fix-files' },
        { name: 'Fix unused exports only', value: 'fix-exports' },
        { name: 'Select issues to fix', value: 'select' },
        { name: 'Back to menu', value: 'back' },
      ],
    },
  ]);

  if (action === 'view') {
    await terminalReporter.generate(results, config);
  } else if (action === 'fix-all') {
    await confirmAndFix(results, config);
  } else if (action === 'fix-files' && deadFiles.length > 0) {
    await confirmAndFix(filterResultsByType(results, ['dead-file']), config);
  } else if (action === 'fix-exports' && unusedExports.length > 0) {
    await confirmAndFix(filterResultsByType(results, ['unused-export']), config);
  } else if (action === 'select') {
    await selectAndFix(findings, config);
  }
}

async function runDepsInteractive(config: any): Promise<void> {
  console.log(chalk.cyan('\nAnalyzing dependencies...\n'));

  const context = await createContext(config);
  const results = await runAnalyzers(context, ['deps']);

  logger.stopSpinner();
  await terminalReporter.generate(results, config);

  await inquirer.prompt([
    {
      type: 'input',
      name: 'continue',
      message: 'Press Enter to continue...',
    },
  ]);
}

async function runSizeInteractive(config: any): Promise<void> {
  console.log(chalk.cyan('\nAnalyzing file and function sizes...\n'));

  const context = await createContext(config);
  const results = await runAnalyzers(context, ['size']);

  logger.stopSpinner();
  await terminalReporter.generate(results, config);

  await inquirer.prompt([
    {
      type: 'input',
      name: 'continue',
      message: 'Press Enter to continue...',
    },
  ]);
}

async function runComplexityInteractive(config: any): Promise<void> {
  console.log(chalk.cyan('\nAnalyzing code complexity...\n'));

  const context = await createContext(config);
  const results = await runAnalyzers(context, ['complexity']);

  logger.stopSpinner();
  await terminalReporter.generate(results, config);

  await inquirer.prompt([
    {
      type: 'input',
      name: 'continue',
      message: 'Press Enter to continue...',
    },
  ]);
}

async function runEnvInteractive(config: any): Promise<void> {
  console.log(chalk.cyan('\nAuditing environment variables...\n'));

  const context = await createContext(config);
  const results = await runAnalyzers(context, ['env']);

  logger.stopSpinner();
  await terminalReporter.generate(results, config);

  await inquirer.prompt([
    {
      type: 'input',
      name: 'continue',
      message: 'Press Enter to continue...',
    },
  ]);
}

async function generateReportInteractive(config: any): Promise<void> {
  const { format } = await inquirer.prompt([
    {
      type: 'list',
      name: 'format',
      message: 'Select report format:',
      choices: [
        { name: 'HTML (visual report)', value: 'html' },
        { name: 'Markdown', value: 'markdown' },
        { name: 'JSON', value: 'json' },
      ],
    },
  ]);

  console.log(chalk.cyan(`\nGenerating ${format} report...\n`));

  const context = await createContext(config);
  const results = await runAnalyzers(context);

  logger.stopSpinner();

  const { getReporter } = await import('../../reporters/index.js');
  const reporter = getReporter(format);

  if (reporter) {
    await reporter.generate(results, config);
  }

  console.log(chalk.green(`\n✓ Report generated\n`));
}

async function configureThresholds(config: any): Promise<void> {
  const { threshold } = await inquirer.prompt([
    {
      type: 'list',
      name: 'threshold',
      message: 'Which threshold would you like to configure?',
      choices: [
        { name: `Max file lines (current: ${config.maxFileLines})`, value: 'maxFileLines' },
        { name: `Max function lines (current: ${config.maxFunctionLines})`, value: 'maxFunctionLines' },
        { name: 'Back to menu', value: 'back' },
      ],
    },
  ]);

  if (threshold === 'back') return;

  const { value } = await inquirer.prompt([
    {
      type: 'number',
      name: 'value',
      message: `Enter new value for ${threshold}:`,
      default: config[threshold],
    },
  ]);

  config[threshold] = value;
  console.log(chalk.green(`\n✓ Updated ${threshold} to ${value}\n`));
  console.log(chalk.gray('Note: This change is only for this session. To persist, update surgeon.config.js\n'));
}

async function confirmAndFix(results: AnalysisResults, _config: any): Promise<void> {
  const findings = results.results.flatMap((r) => r.findings);

  console.log(chalk.yellow(`\nThis will modify ${findings.length} item(s).\n`));

  const { confirm } = await inquirer.prompt([
    {
      type: 'confirm',
      name: 'confirm',
      message: 'Proceed with fixes?',
      default: false,
    },
  ]);

  if (!confirm) {
    console.log(chalk.gray('Cancelled.\n'));
    return;
  }

  const fixResults = await applyFixes(results, { dryRun: false });
  const fixed = fixResults.filter((r) => r.fixed);

  console.log(chalk.green(`\n✓ Fixed ${fixed.length} issue(s)\n`));
}

async function selectAndFix(findings: Finding[], _config: any): Promise<void> {
  const choices = findings.map((f, i) => ({
    name: `[${f.type}] ${f.message.substring(0, 60)}${f.message.length > 60 ? '...' : ''}`,
    value: i,
  }));

  const { selected } = await inquirer.prompt([
    {
      type: 'checkbox',
      name: 'selected',
      message: 'Select issues to fix:',
      choices,
      pageSize: 15,
    },
  ]);

  if (selected.length === 0) {
    console.log(chalk.gray('No items selected.\n'));
    return;
  }

  const selectedFindings = selected.map((i: number) => findings[i]);

  // Create filtered results
  const filteredResults: AnalysisResults = {
    results: [
      {
        analyzer: 'deadcode',
        findings: selectedFindings,
        stats: { filesAnalyzed: 0 },
        duration: 0,
      },
    ],
    hasErrors: false,
    hasWarnings: true,
    totalFindings: selectedFindings.length,
    timestamp: new Date().toISOString(),
    duration: 0,
  };

  await confirmAndFix(filteredResults, _config);
}

function filterResultsByType(results: AnalysisResults, types: string[]): AnalysisResults {
  return {
    ...results,
    results: results.results.map((r) => ({
      ...r,
      findings: r.findings.filter((f) => types.includes(f.type)),
    })),
    totalFindings: results.results
      .flatMap((r) => r.findings)
      .filter((f) => types.includes(f.type)).length,
  };
}
