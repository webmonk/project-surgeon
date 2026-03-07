import { Command } from 'commander';
import chalk from 'chalk';
import { writeFile, access } from 'node:fs/promises';
import { join } from 'node:path';
import { loadConfig } from '../../core/config.js';
import { generatePluginTemplate } from '../../core/plugins.js';

export const pluginCommand = new Command('plugin')
  .description('Manage surgeon plugins')
  .addCommand(
    new Command('create')
      .description('Create a new plugin from template')
      .argument('<name>', 'Plugin name')
      .option('--cwd <path>', 'Working directory')
      .option('--force', 'Overwrite existing file', false)
      .action(async (name: string, options) => {
        const config = await loadConfig({ cwd: options.cwd });

        // Sanitize name
        const safeName = name.replace(/[^a-zA-Z0-9-_]/g, '-');
        const fileName = safeName.endsWith('.js') ? safeName : `${safeName}.js`;
        const pluginPath = join(config.rootDir, fileName);

        // Check if file exists
        try {
          await access(pluginPath);
          if (!options.force) {
            console.error(chalk.red(`File already exists: ${pluginPath}`));
            console.error(chalk.gray('Use --force to overwrite'));
            process.exit(1);
          }
        } catch {
          // File doesn't exist, proceed
        }

        const template = generatePluginTemplate().replace(
          'my-custom-plugin',
          safeName
        );

        await writeFile(pluginPath, template, 'utf-8');

        console.log(chalk.green(`✓ Created plugin template: ${pluginPath}`));
        console.log(chalk.gray('\nTo use this plugin, add it to your surgeon.config.js:'));
        console.log(chalk.cyan(`  plugins: ['./${fileName}']`));
      })
  )
  .addCommand(
    new Command('list')
      .description('List available plugins')
      .option('--cwd <path>', 'Working directory')
      .action(async (options) => {
        const config = await loadConfig({ cwd: options.cwd });

        console.log(chalk.cyan('Configured plugins:\n'));

        if (!config.plugins || config.plugins.length === 0) {
          console.log(chalk.gray('  No plugins configured'));
          console.log(chalk.gray('\nTo add plugins, update your surgeon.config.js:'));
          console.log(chalk.cyan('  plugins: [\'./my-plugin.js\', \'surgeon-plugin-example\']'));
          return;
        }

        for (const plugin of config.plugins) {
          console.log(`  ${chalk.green('•')} ${plugin}`);
        }
      })
  );
