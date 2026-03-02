import chalk from 'chalk';
import type { Reporter, AnalysisResults, SurgeonConfig, Finding } from '../types/index.js';
import {
  formatLocation,
  formatDuration,
  formatCount,
  getSeverityColor,
  getSeverityIcon,
} from '../utils/format.js';

/**
 * Reporter that outputs to the terminal with colors
 */
export const terminalReporter: Reporter = {
  name: 'terminal',
  format: 'terminal',

  async generate(results: AnalysisResults, _config: SurgeonConfig): Promise<void> {
    console.log();

    // Group findings by analyzer
    for (const result of results.results) {
      if (result.findings.length === 0) {
        continue;
      }

      // Analyzer header
      console.log(chalk.bold.underline(result.analyzer.toUpperCase()));

      // Group findings by type
      const byType = groupByType(result.findings);

      for (const [type, findings] of byType) {
        console.log(chalk.gray(`  ${formatFindingType(type)} (${findings.length})`));

        for (const finding of findings) {
          printFinding(finding);
        }

        console.log();
      }
    }

    // Summary
    printSummary(results);
  },
};

function groupByType(findings: Finding[]): Map<string, Finding[]> {
  const groups = new Map<string, Finding[]>();

  for (const finding of findings) {
    if (!groups.has(finding.type)) {
      groups.set(finding.type, []);
    }
    groups.get(finding.type)!.push(finding);
  }

  return groups;
}

function formatFindingType(type: string): string {
  return type
    .split('-')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

function printFinding(finding: Finding): void {
  const color = getSeverityColor(finding.severity);
  const icon = getSeverityIcon(finding.severity);

  console.log(color(`    ${icon} ${finding.message}`));

  const location = formatLocation(finding.file, finding.line, finding.column);
  console.log(chalk.gray(`      ${location}`));
}

function printSummary(results: AnalysisResults): void {
  console.log(chalk.gray('━'.repeat(50)));
  console.log();

  const errors = results.results.flatMap((r) => r.findings.filter((f) => f.severity === 'error'));
  const warnings = results.results.flatMap((r) =>
    r.findings.filter((f) => f.severity === 'warning')
  );
  const infos = results.results.flatMap((r) => r.findings.filter((f) => f.severity === 'info'));

  const parts: string[] = [];

  if (errors.length > 0) {
    parts.push(chalk.red(formatCount(errors.length, 'error')));
  }

  if (warnings.length > 0) {
    parts.push(chalk.yellow(formatCount(warnings.length, 'warning')));
  }

  if (infos.length > 0) {
    parts.push(chalk.blue(formatCount(infos.length, 'info')));
  }

  if (parts.length === 0) {
    console.log(chalk.green('No issues found!'));
  } else {
    console.log(`Summary: ${parts.join(', ')}`);
  }

  console.log(chalk.gray(`Completed in ${formatDuration(results.duration)}`));
  console.log();
}
