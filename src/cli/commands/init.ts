import { Command } from 'commander';
import { writeFile, access } from 'node:fs/promises';
import { join } from 'node:path';
import chalk from 'chalk';
import type { CliOptions } from '../../types/index.js';
import { generateConfigTemplate } from '../../core/config.js';
import { logger, formatError, getExitCode } from '../../core/index.js';

export function registerInitCommand(program: Command): void {
  program
    .command('init')
    .description('Create a starter configuration file')
    .option('--cwd <path>', 'Working directory', process.cwd())
    .option('--format <type>', 'Config format (js, json)', 'js')
    .option('--force', 'Overwrite existing config')
    .action(async (options: CliOptions & { format?: 'js' | 'json'; force?: boolean }) => {
      try {
        const rootDir = options.cwd ?? process.cwd();
        const format = options.format ?? 'js';
        const filename = format === 'json' ? 'surgeon.config.json' : 'surgeon.config.js';
        const filepath = join(rootDir, filename);

        logger.info(chalk.bold('surgeon init'));
        logger.newline();

        // Check if config already exists
        if (!options.force) {
          try {
            await access(filepath);
            logger.error(`Config file already exists: ${filename}`);
            logger.info('Use --force to overwrite');
            process.exit(1);
          } catch {
            // File doesn't exist, continue
          }
        }

        // Generate config content
        const content = generateConfigTemplate(format);

        // Write config file
        await writeFile(filepath, content, 'utf-8');

        logger.success(`Created ${filename}`);
        logger.newline();
        logger.info('You can now customize your configuration.');
        logger.info(`Run ${chalk.cyan('surgeon scan')} to analyze your codebase.`);

        process.exit(0);
      } catch (error) {
        logger.error(formatError(error));
        process.exit(getExitCode(error));
      }
    });
}
