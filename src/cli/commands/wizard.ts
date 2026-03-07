import { Command } from 'commander';
import inquirer from 'inquirer';
import { writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { logger } from '../../core/logger.js';
import type { UserConfig } from '../../types/index.js';

interface WizardAnswers {
  projectType: 'web-frontend' | 'node-backend' | 'fullstack' | 'library' | 'custom';
  framework?: 'react' | 'vue' | 'angular' | 'svelte' | 'none';
  typescript: boolean;
  analyzers: string[];
  strictness: 'relaxed' | 'standard' | 'strict';
  configFormat: 'js' | 'json';
  outputFormat: string[];
}

const ANALYZER_PRESETS = {
  'web-frontend': ['deadcode', 'deps', 'size', 'complexity', 'security', 'a11y'],
  'node-backend': ['deadcode', 'deps', 'env', 'size', 'complexity', 'security'],
  fullstack: ['deadcode', 'deps', 'env', 'size', 'complexity', 'security', 'a11y'],
  library: ['deadcode', 'deps', 'size', 'complexity', 'naming'],
  custom: [],
};

const STRICTNESS_CONFIG = {
  relaxed: {
    maxFileLines: 800,
    maxFunctionLines: 80,
    maxCyclomaticComplexity: 15,
    maxCognitiveComplexity: 20,
  },
  standard: {
    maxFileLines: 500,
    maxFunctionLines: 50,
    maxCyclomaticComplexity: 10,
    maxCognitiveComplexity: 15,
  },
  strict: {
    maxFileLines: 300,
    maxFunctionLines: 30,
    maxCyclomaticComplexity: 7,
    maxCognitiveComplexity: 10,
  },
};

export const wizardCommand = new Command('wizard')
  .description('Interactive configuration wizard')
  .option('-c, --cwd <dir>', 'Working directory')
  .action(async (options: { cwd?: string }) => {
    await runWizard(options);
  });

async function runWizard(options: { cwd?: string }): Promise<void> {
  const cwd = resolve(options.cwd ?? process.cwd());

  console.log('\n🔧 Surgeon Configuration Wizard\n');
  console.log('This wizard will help you set up your surgeon configuration.\n');

  // Check for existing config
  const existingConfig = ['surgeon.config.js', 'surgeon.config.mjs', 'surgeon.config.json'].find(
    (f) => existsSync(join(cwd, f))
  );

  if (existingConfig) {
    const { overwrite } = await inquirer.prompt<{ overwrite: boolean }>([
      {
        type: 'confirm',
        name: 'overwrite',
        message: `Found existing ${existingConfig}. Overwrite?`,
        default: false,
      },
    ]);

    if (!overwrite) {
      logger.info('Wizard cancelled');
      return;
    }
  }

  // Project type
  const { projectType } = await inquirer.prompt<Pick<WizardAnswers, 'projectType'>>([
    {
      type: 'list',
      name: 'projectType',
      message: 'What type of project is this?',
      choices: [
        { name: 'Web Frontend (React, Vue, etc.)', value: 'web-frontend' },
        { name: 'Node.js Backend', value: 'node-backend' },
        { name: 'Full Stack (Frontend + Backend)', value: 'fullstack' },
        { name: 'Library/Package', value: 'library' },
        { name: 'Custom (choose analyzers manually)', value: 'custom' },
      ],
    },
  ]);

  // Framework (for frontend projects)
  let framework: string | undefined;
  if (projectType === 'web-frontend' || projectType === 'fullstack') {
    const response = await inquirer.prompt<{ framework: string }>([
      {
        type: 'list',
        name: 'framework',
        message: 'Which frontend framework are you using?',
        choices: [
          { name: 'React', value: 'react' },
          { name: 'Vue', value: 'vue' },
          { name: 'Angular', value: 'angular' },
          { name: 'Svelte', value: 'svelte' },
          { name: 'None / Other', value: 'none' },
        ],
      },
    ]);
    framework = response.framework;
  }

  // TypeScript
  const { typescript } = await inquirer.prompt<Pick<WizardAnswers, 'typescript'>>([
    {
      type: 'confirm',
      name: 'typescript',
      message: 'Is this a TypeScript project?',
      default: existsSync(join(cwd, 'tsconfig.json')),
    },
  ]);

  // Analyzers
  let analyzers: string[];
  if (projectType === 'custom') {
    const response = await inquirer.prompt<{ analyzers: string[] }>([
      {
        type: 'checkbox',
        name: 'analyzers',
        message: 'Which analyzers do you want to enable?',
        choices: [
          { name: 'Dead Code Detection', value: 'deadcode', checked: true },
          { name: 'Dependency Analysis', value: 'deps', checked: true },
          { name: 'Environment Variable Checks', value: 'env', checked: true },
          { name: 'File/Function Size', value: 'size', checked: true },
          { name: 'Complexity Analysis', value: 'complexity', checked: true },
          { name: 'Naming Conventions', value: 'naming' },
          { name: 'Security Patterns', value: 'security', checked: true },
          { name: 'Import Organization', value: 'imports' },
          { name: 'Accessibility (JSX)', value: 'a11y' },
        ],
      },
    ]);
    analyzers = response.analyzers;
  } else {
    analyzers = ANALYZER_PRESETS[projectType];
  }

  // Strictness
  const { strictness } = await inquirer.prompt<Pick<WizardAnswers, 'strictness'>>([
    {
      type: 'list',
      name: 'strictness',
      message: 'How strict should the analysis be?',
      choices: [
        { name: 'Relaxed (larger thresholds, fewer warnings)', value: 'relaxed' },
        { name: 'Standard (recommended defaults)', value: 'standard' },
        { name: 'Strict (smaller thresholds, more warnings)', value: 'strict' },
      ],
      default: 'standard',
    },
  ]);

  // Output format
  const { outputFormat } = await inquirer.prompt<Pick<WizardAnswers, 'outputFormat'>>([
    {
      type: 'checkbox',
      name: 'outputFormat',
      message: 'Which output formats do you want?',
      choices: [
        { name: 'Terminal (console output)', value: 'terminal', checked: true },
        { name: 'JSON (for CI/tooling)', value: 'json' },
        { name: 'HTML (visual report)', value: 'html' },
        { name: 'Markdown', value: 'markdown' },
      ],
    },
  ]);

  // Config format
  const { configFormat } = await inquirer.prompt<Pick<WizardAnswers, 'configFormat'>>([
    {
      type: 'list',
      name: 'configFormat',
      message: 'Which configuration format do you prefer?',
      choices: [
        { name: 'JavaScript (surgeon.config.js)', value: 'js' },
        { name: 'JSON (surgeon.config.json)', value: 'json' },
      ],
    },
  ]);

  // Generate config
  const config = generateConfig({
    projectType,
    framework,
    typescript,
    analyzers,
    strictness,
    outputFormat,
  });

  // Write config file
  const filename = configFormat === 'json' ? 'surgeon.config.json' : 'surgeon.config.js';
  const filepath = join(cwd, filename);
  const content = configFormat === 'json' ? formatJsonConfig(config) : formatJsConfig(config);

  await writeFile(filepath, content);

  console.log('\n✅ Configuration created successfully!\n');
  console.log(`   ${filepath}\n`);
  console.log('Next steps:');
  console.log('   surgeon scan         # Run analysis');
  console.log('   surgeon --help       # See all commands');
  console.log('');
}

interface ConfigOptions {
  projectType: string;
  framework?: string;
  typescript: boolean;
  analyzers: string[];
  strictness: 'relaxed' | 'standard' | 'strict';
  outputFormat: string[];
}

function generateConfig(options: ConfigOptions): UserConfig {
  const strictnessConfig = STRICTNESS_CONFIG[options.strictness];

  const config: UserConfig = {
    include: options.typescript
      ? ['**/*.{ts,tsx,js,jsx}']
      : ['**/*.{js,jsx}'],
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      '**/build/**',
      '**/coverage/**',
    ],
    maxFileLines: strictnessConfig.maxFileLines,
    maxFunctionLines: strictnessConfig.maxFunctionLines,
    analyzers: {},
    reporters: options.outputFormat as ('terminal' | 'json' | 'html' | 'markdown')[],
  };

  // Configure analyzers
  const allAnalyzers = [
    'deadcode', 'deps', 'env', 'size', 'complexity', 'naming', 'security', 'imports', 'a11y'
  ];

  for (const analyzer of allAnalyzers) {
    const enabled = options.analyzers.includes(analyzer);

    switch (analyzer) {
      case 'deadcode':
        config.analyzers!.deadcode = { enabled };
        break;
      case 'deps':
        config.analyzers!.deps = { enabled };
        break;
      case 'env':
        config.analyzers!.env = { enabled, files: ['.env', '.env.local', '.env.example'] };
        break;
      case 'size':
        config.analyzers!.size = { enabled };
        break;
      case 'complexity':
        config.analyzers!.complexity = {
          enabled,
          maxCyclomaticComplexity: strictnessConfig.maxCyclomaticComplexity,
          maxCognitiveComplexity: strictnessConfig.maxCognitiveComplexity,
        };
        break;
      case 'naming':
        config.analyzers!.naming = {
          enabled,
          conventions: {
            variables: 'camelCase',
            functions: 'camelCase',
            classes: 'PascalCase',
            types: 'PascalCase',
            constants: 'UPPER_SNAKE_CASE',
          },
        };
        break;
      case 'security':
        config.analyzers!.security = { enabled };
        break;
      case 'imports':
        config.analyzers!.imports = {
          enabled,
          sortOrder: ['builtin', 'external', 'internal', 'parent', 'sibling', 'index'],
          groupGap: true,
        };
        break;
      case 'a11y':
        config.analyzers!.a11y = { enabled };
        break;
    }
  }

  return config;
}

function formatJsonConfig(config: UserConfig): string {
  return JSON.stringify(config, null, 2) + '\n';
}

function formatJsConfig(config: UserConfig): string {
  return `/** @type {import('surgeon-cli').UserConfig} */
export default ${JSON.stringify(config, null, 2).replace(/"([^"]+)":/g, '$1:')};
`;
}
