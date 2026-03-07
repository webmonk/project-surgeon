import { Command } from 'commander';
import chalk from 'chalk';
import type { CliOptions } from '../../types/index.js';
import { loadConfig } from '../../core/config.js';
import { createContext } from '../../core/context.js';
import { logger, formatError, getExitCode } from '../../core/index.js';
import { envAnalyzer } from '../../analyzers/index.js';
import { terminalReporter } from '../../reporters/index.js';
import { printJsonResults } from '../../reporters/json.reporter.js';

export function registerEnvCommand(program: Command): void {
  program
    .command('env')
    .description('Audit environment variable usage')
    .argument('[subcommand]', 'Subcommand (check)', 'check')
    .option('--cwd <path>', 'Working directory', process.cwd())
    .option('--config <path>', 'Path to config file')
    .option('--json', 'Output as JSON')
    .option('--quiet', 'Suppress progress output')
    .option('--env-file <path>', 'Env file to check (can be specified multiple times)', collect, [])
    .option('--strict', 'Treat unused variables as errors')
    .action(
      async (
        subcommand: string,
        options: CliOptions & { envFile?: string[]; strict?: boolean }
      ) => {
        try {
          if (subcommand !== 'check') {
            logger.error(`Unknown subcommand: ${subcommand}. Use "surgeon env check"`);
            process.exit(2);
          }

          if (options.quiet) {
            logger.setQuiet(true);
          }

          const config = await loadConfig(options);

          // Override env files if specified
          if (options.envFile && options.envFile.length > 0) {
            config.analyzers.env.files = options.envFile;
          }

          logger.info(chalk.bold('surgeon env check'));
          logger.newline();

          const context = await createContext(config);

          logger.startSpinner('Scanning for environment variable usage...');

          const result = await envAnalyzer.analyze(context);

          logger.succeedSpinner(
            `Found ${result.stats['usedVariables']} variables used, ${result.stats['definedVariables']} defined`
          );
          logger.newline();

          // Upgrade unused to warnings in strict mode
          let findings = result.findings;
          if (options.strict) {
            findings = findings.map((f) =>
              f.type === 'unused-env-var' ? { ...f, severity: 'warning' as const } : f
            );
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
            await terminalReporter.generate(results, config);
          }

          // Exit with error if missing variables found
          const hasMissing = findings.some((f) => f.type === 'missing-env-var');
          const hasUnused = options.strict && findings.some((f) => f.type === 'unused-env-var');
          process.exit(hasMissing || hasUnused ? 1 : 0);
        } catch (error) {
          logger.error(formatError(error));
          process.exit(getExitCode(error));
        }
      }
    );
}

function collect(value: string, previous: string[]): string[] {
  return previous.concat([value]);
}
