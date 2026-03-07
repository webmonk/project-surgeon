#!/usr/bin/env node

import { Command } from 'commander';
import { registerScanCommand } from './commands/scan.js';
import { registerDeadcodeCommand } from './commands/deadcode.js';
import { registerDepsCommand } from './commands/deps.js';
import { registerEnvCommand } from './commands/env.js';
import { registerReportCommand } from './commands/report.js';
import { registerInitCommand } from './commands/init.js';
import { watchCommand } from './commands/watch.js';
import { changedCommand } from './commands/changed.js';
import { baselineCommand } from './commands/baseline.js';
import { fixCommand } from './commands/fix.js';
import { ciCommand } from './commands/ci.js';
import { interactiveCommand } from './commands/interactive.js';
import { pluginCommand } from './commands/plugin.js';
import { monorepoCommand } from './commands/monorepo.js';
import { wizardCommand } from './commands/wizard.js';

const program = new Command();

program
  .name('surgeon')
  .description('A CLI tool for analyzing and cleaning codebases')
  .version('0.1.0');

// Register commands
registerScanCommand(program);
registerDeadcodeCommand(program);
registerDepsCommand(program);
registerEnvCommand(program);
registerReportCommand(program);
registerInitCommand(program);
program.addCommand(watchCommand);
program.addCommand(changedCommand);
program.addCommand(baselineCommand);
program.addCommand(fixCommand);
program.addCommand(ciCommand);
program.addCommand(interactiveCommand);
program.addCommand(pluginCommand);
program.addCommand(monorepoCommand);
program.addCommand(wizardCommand);

// Parse arguments
program.parse();
