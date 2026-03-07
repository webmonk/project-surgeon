import { Command } from 'commander';
import { resolve } from 'node:path';
import { detectMonorepo } from '../../utils/monorepo.js';
import { loadConfig } from '../../core/config.js';
import { createContext } from '../../core/context.js';
import { runAnalyzers } from '../../analyzers/index.js';
import { logger } from '../../core/logger.js';
import type { AnalysisResults, Finding } from '../../types/index.js';

interface MonorepoScanOptions {
  cwd?: string;
  packages?: string[];
  all?: boolean;
  json?: boolean;
  parallel?: boolean;
}

export const monorepoCommand = new Command('monorepo')
  .description('Analyze a monorepo workspace')
  .addCommand(
    new Command('scan')
      .description('Scan all or selected packages in a monorepo')
      .option('-c, --cwd <dir>', 'Working directory')
      .option('-p, --packages <packages...>', 'Specific packages to analyze')
      .option('-a, --all', 'Analyze all packages')
      .option('--json', 'Output as JSON')
      .option('--parallel', 'Run package analysis in parallel')
      .action(async (options: MonorepoScanOptions) => {
        await runMonorepoScan(options);
      })
  )
  .addCommand(
    new Command('list')
      .description('List all packages in the monorepo')
      .option('-c, --cwd <dir>', 'Working directory')
      .option('--json', 'Output as JSON')
      .action(async (options: { cwd?: string; json?: boolean }) => {
        await listPackages(options);
      })
  )
  .addCommand(
    new Command('info')
      .description('Show monorepo configuration info')
      .option('-c, --cwd <dir>', 'Working directory')
      .action(async (options: { cwd?: string }) => {
        await showInfo(options);
      })
  );

async function runMonorepoScan(options: MonorepoScanOptions): Promise<void> {
  const cwd = resolve(options.cwd ?? process.cwd());
  const monorepo = await detectMonorepo(cwd);

  if (!monorepo) {
    logger.error('No monorepo detected in this directory');
    process.exit(1);
  }

  logger.info(`Detected ${monorepo.type} monorepo at ${monorepo.root}`);
  logger.info(`Found ${monorepo.packages.length} packages`);

  // Filter packages if specified
  let packagesToAnalyze = monorepo.packages;
  if (options.packages && options.packages.length > 0) {
    packagesToAnalyze = monorepo.packages.filter((pkg) =>
      options.packages!.some((p) => pkg.name === p || pkg.name.includes(p))
    );

    if (packagesToAnalyze.length === 0) {
      logger.error(`No packages found matching: ${options.packages.join(', ')}`);
      process.exit(1);
    }
  }

  const allResults: Map<string, AnalysisResults> = new Map();

  if (options.parallel) {
    // Run package analysis in parallel
    const promises = packagesToAnalyze.map(async (pkg) => {
      const result = await analyzePackage(pkg.path, pkg.name);
      return { name: pkg.name, result };
    });

    const outcomes = await Promise.all(promises);
    for (const { name, result } of outcomes) {
      allResults.set(name, result);
    }
  } else {
    // Run sequentially
    for (const pkg of packagesToAnalyze) {
      logger.info(`\nAnalyzing ${pkg.name}...`);
      const result = await analyzePackage(pkg.path, pkg.name);
      allResults.set(pkg.name, result);
    }
  }

  // Aggregate results
  const aggregated = aggregateResults(allResults);

  if (options.json) {
    console.log(JSON.stringify({
      monorepo: {
        root: monorepo.root,
        type: monorepo.type,
        packagesAnalyzed: packagesToAnalyze.map((p) => p.name),
      },
      summary: {
        totalFindings: aggregated.totalFindings,
        hasErrors: aggregated.hasErrors,
        hasWarnings: aggregated.hasWarnings,
      },
      packageResults: Object.fromEntries(
        Array.from(allResults.entries()).map(([name, results]) => [
          name,
          {
            findings: results.totalFindings,
            hasErrors: results.hasErrors,
          },
        ])
      ),
      findings: aggregated.findings,
    }, null, 2));
  } else {
    // Print summary
    console.log('\n' + '='.repeat(60));
    console.log('MONOREPO ANALYSIS SUMMARY');
    console.log('='.repeat(60));

    for (const [name, results] of allResults) {
      const icon = results.hasErrors ? '✗' : results.hasWarnings ? '⚠' : '✓';
      console.log(`${icon} ${name}: ${results.totalFindings} findings`);
    }

    console.log('\n' + '-'.repeat(60));
    console.log(`Total: ${aggregated.totalFindings} findings across ${packagesToAnalyze.length} packages`);

    if (aggregated.hasErrors) {
      console.log('\n⚠ Some packages have errors that should be addressed.');
    }
  }

  if (aggregated.hasErrors) {
    process.exit(1);
  }
}

async function analyzePackage(
  packagePath: string,
  _packageName: string
): Promise<AnalysisResults> {
  const config = await loadConfig({ cwd: packagePath });
  const context = await createContext(config);
  return runAnalyzers(context);
}

function aggregateResults(
  allResults: Map<string, AnalysisResults>
): {
  totalFindings: number;
  hasErrors: boolean;
  hasWarnings: boolean;
  findings: Finding[];
} {
  let totalFindings = 0;
  let hasErrors = false;
  let hasWarnings = false;
  const allFindings: Finding[] = [];

  for (const results of allResults.values()) {
    totalFindings += results.totalFindings;
    hasErrors = hasErrors || results.hasErrors;
    hasWarnings = hasWarnings || results.hasWarnings;
    for (const result of results.results) {
      allFindings.push(...result.findings);
    }
  }

  return { totalFindings, hasErrors, hasWarnings, findings: allFindings };
}

async function listPackages(options: { cwd?: string; json?: boolean }): Promise<void> {
  const cwd = resolve(options.cwd ?? process.cwd());
  const monorepo = await detectMonorepo(cwd);

  if (!monorepo) {
    logger.error('No monorepo detected in this directory');
    process.exit(1);
  }

  if (options.json) {
    console.log(JSON.stringify(monorepo.packages, null, 2));
  } else {
    console.log(`Found ${monorepo.packages.length} packages:\n`);
    for (const pkg of monorepo.packages) {
      console.log(`  ${pkg.name}`);
      console.log(`    Path: ${pkg.path}`);
    }
  }
}

async function showInfo(options: { cwd?: string }): Promise<void> {
  const cwd = resolve(options.cwd ?? process.cwd());
  const monorepo = await detectMonorepo(cwd);

  if (!monorepo) {
    logger.error('No monorepo detected in this directory');
    process.exit(1);
  }

  console.log('Monorepo Information:');
  console.log('='.repeat(40));
  console.log(`  Type: ${monorepo.type}`);
  console.log(`  Root: ${monorepo.root}`);
  console.log(`  Workspace Patterns:`);
  for (const pattern of monorepo.workspacePatterns) {
    console.log(`    - ${pattern}`);
  }
  console.log(`  Packages: ${monorepo.packages.length}`);
}
