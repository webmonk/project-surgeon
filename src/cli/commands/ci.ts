import { Command } from 'commander';
import chalk from 'chalk';
import { writeFile, mkdir, access } from 'node:fs/promises';
import { join } from 'node:path';
import { loadConfig } from '../../core/config.js';

export const ciCommand = new Command('ci')
  .description('Generate CI/CD configuration files')
  .addCommand(
    new Command('github-actions')
      .description('Generate GitHub Actions workflow')
      .option('--cwd <path>', 'Working directory')
      .option('--fail-on <level>', 'Fail on severity level (error|warning|info)', 'error')
      .option('--force', 'Overwrite existing workflow file', false)
      .action(async (options) => {
        const config = await loadConfig({ cwd: options.cwd });
        const workflowDir = join(config.rootDir, '.github', 'workflows');
        const workflowPath = join(workflowDir, 'surgeon.yml');

        // Check if file exists
        try {
          await access(workflowPath);
          if (!options.force) {
            console.error(chalk.red(`Workflow file already exists: ${workflowPath}`));
            console.error(chalk.gray('Use --force to overwrite'));
            process.exit(1);
          }
        } catch {
          // File doesn't exist, proceed
        }

        const workflow = generateGitHubActionsWorkflow(options.failOn);

        await mkdir(workflowDir, { recursive: true });
        await writeFile(workflowPath, workflow, 'utf-8');

        console.log(chalk.green(`✓ Created GitHub Actions workflow: ${workflowPath}`));
        console.log(chalk.gray('\nThe workflow will:'));
        console.log(chalk.gray('  - Run on push and pull requests'));
        console.log(chalk.gray(`  - Fail if ${options.failOn} or higher severity issues are found`));
        console.log(chalk.gray('  - Upload HTML report as artifact'));
      })
  )
  .addCommand(
    new Command('pre-commit')
      .description('Generate pre-commit hook configuration')
      .option('--cwd <path>', 'Working directory')
      .option('--force', 'Overwrite existing config', false)
      .action(async (options) => {
        const config = await loadConfig({ cwd: options.cwd });
        const configPath = join(config.rootDir, '.pre-commit-config.yaml');

        // Check if file exists
        try {
          await access(configPath);
          if (!options.force) {
            console.error(chalk.red(`Pre-commit config already exists: ${configPath}`));
            console.error(chalk.gray('Use --force to overwrite'));
            process.exit(1);
          }
        } catch {
          // File doesn't exist, proceed
        }

        const preCommitConfig = generatePreCommitConfig();

        await writeFile(configPath, preCommitConfig, 'utf-8');

        console.log(chalk.green(`✓ Created pre-commit config: ${configPath}`));
        console.log(chalk.gray('\nTo enable:'));
        console.log(chalk.cyan('  pip install pre-commit'));
        console.log(chalk.cyan('  pre-commit install'));
      })
  )
  .addCommand(
    new Command('husky')
      .description('Generate Husky pre-commit hook')
      .option('--cwd <path>', 'Working directory')
      .option('--force', 'Overwrite existing hook', false)
      .action(async (options) => {
        const config = await loadConfig({ cwd: options.cwd });
        const huskyDir = join(config.rootDir, '.husky');
        const hookPath = join(huskyDir, 'pre-commit');

        // Check if file exists
        try {
          await access(hookPath);
          if (!options.force) {
            console.error(chalk.red(`Husky hook already exists: ${hookPath}`));
            console.error(chalk.gray('Use --force to overwrite'));
            process.exit(1);
          }
        } catch {
          // File doesn't exist, proceed
        }

        const huskyHook = generateHuskyHook();

        await mkdir(huskyDir, { recursive: true });
        await writeFile(hookPath, huskyHook, { mode: 0o755 });

        console.log(chalk.green(`✓ Created Husky pre-commit hook: ${hookPath}`));
        console.log(chalk.gray('\nMake sure Husky is installed:'));
        console.log(chalk.cyan('  npm install husky --save-dev'));
        console.log(chalk.cyan('  npx husky init'));
      })
  )
  .addCommand(
    new Command('lint-staged')
      .description('Generate lint-staged configuration')
      .option('--cwd <path>', 'Working directory')
      .action(async () => {
        const lintStagedConfig = generateLintStagedConfig();

        console.log(chalk.cyan('Add this to your package.json:\n'));
        console.log(lintStagedConfig);
        console.log(chalk.gray('\nOr create a .lintstagedrc.json file with this content'));
      })
  );

function generateGitHubActionsWorkflow(failOn: string): string {
  return `name: Code Analysis

on:
  push:
    branches: [main, master]
  pull_request:
    branches: [main, master]

jobs:
  analyze:
    name: Run Surgeon Analysis
    runs-on: ubuntu-latest

    steps:
      - name: Checkout code
        uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'

      - name: Install dependencies
        run: npm ci

      - name: Install Surgeon
        run: npm install -g surgeon-cli

      - name: Run analysis
        run: surgeon scan --fail-on ${failOn}

      - name: Generate HTML report
        if: always()
        run: surgeon report html --run

      - name: Upload report
        if: always()
        uses: actions/upload-artifact@v4
        with:
          name: surgeon-report
          path: .surgeon/report.html
          retention-days: 30

      - name: Comment on PR
        if: github.event_name == 'pull_request' && failure()
        uses: actions/github-script@v7
        with:
          script: |
            github.rest.issues.createComment({
              issue_number: context.issue.number,
              owner: context.repo.owner,
              repo: context.repo.repo,
              body: '⚠️ Code analysis found issues. Check the [workflow run](' + context.serverUrl + '/' + context.repo.owner + '/' + context.repo.repo + '/actions/runs/' + context.runId + ') for details.'
            })
`;
}

function generatePreCommitConfig(): string {
  return `repos:
  - repo: local
    hooks:
      - id: surgeon-changed
        name: Surgeon (changed files)
        entry: npx surgeon changed --uncommitted --fail-on warning
        language: system
        pass_filenames: false
        stages: [commit]

      - id: surgeon-baseline
        name: Surgeon (baseline check)
        entry: npx surgeon baseline check --fail-on-new
        language: system
        pass_filenames: false
        stages: [push]
`;
}

function generateHuskyHook(): string {
  return `#!/usr/bin/env sh
. "$(dirname -- "$0")/_/husky.sh"

# Run surgeon on changed files
npx surgeon changed --uncommitted --fail-on error

# Optional: run baseline check to prevent new issues
# npx surgeon baseline check --fail-on-new
`;
}

function generateLintStagedConfig(): string {
  return `{
  "lint-staged": {
    "*.{ts,tsx,js,jsx}": [
      "surgeon scan --fail-on error"
    ]
  }
}`;
}
