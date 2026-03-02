import { writeFile, mkdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import type { Reporter, AnalysisResults, SurgeonConfig, Finding } from '../types/index.js';
import { formatDuration, formatLocation } from '../utils/format.js';
import { logger } from '../core/logger.js';

/**
 * Reporter that outputs a markdown report file
 */
export const markdownReporter: Reporter = {
  name: 'markdown',
  format: 'markdown',

  async generate(results: AnalysisResults, config: SurgeonConfig): Promise<void> {
    const outputPath = join(config.rootDir, config.outputDir, 'report.md');

    // Ensure output directory exists
    await mkdir(dirname(outputPath), { recursive: true });

    const content = generateMarkdown(results);

    await writeFile(outputPath, content, 'utf-8');
    logger.success(`Report written to ${outputPath}`);
  },
};

function generateMarkdown(results: AnalysisResults): string {
  const lines: string[] = [];

  // Header
  lines.push('# Surgeon Analysis Report');
  lines.push('');
  lines.push(`**Generated:** ${new Date(results.timestamp).toLocaleString()}`);
  lines.push(`**Duration:** ${formatDuration(results.duration)}`);
  lines.push('');

  // Summary
  lines.push('## Summary');
  lines.push('');
  lines.push('| Analyzer | Findings | Duration |');
  lines.push('|----------|----------|----------|');

  for (const result of results.results) {
    lines.push(
      `| ${result.analyzer} | ${result.findings.length} | ${formatDuration(result.duration)} |`
    );
  }

  lines.push('');

  // Totals
  const errors = countBySeverity(results, 'error');
  const warnings = countBySeverity(results, 'warning');
  const infos = countBySeverity(results, 'info');

  lines.push(`- **Errors:** ${errors}`);
  lines.push(`- **Warnings:** ${warnings}`);
  lines.push(`- **Info:** ${infos}`);
  lines.push('');

  // Detailed findings by analyzer
  for (const result of results.results) {
    if (result.findings.length === 0) {
      continue;
    }

    lines.push(`## ${capitalizeFirst(result.analyzer)}`);
    lines.push('');

    // Stats
    lines.push('### Statistics');
    lines.push('');
    for (const [key, value] of Object.entries(result.stats)) {
      lines.push(`- **${formatStatKey(key)}:** ${value}`);
    }
    lines.push('');

    // Findings
    lines.push('### Findings');
    lines.push('');

    // Group by type
    const byType = groupByType(result.findings);

    for (const [type, findings] of byType) {
      lines.push(`#### ${formatFindingType(type)} (${findings.length})`);
      lines.push('');

      for (const finding of findings) {
        lines.push(formatFindingMarkdown(finding));
      }

      lines.push('');
    }
  }

  // Statistics section
  lines.push('## Statistics');
  lines.push('');

  for (const result of results.results) {
    lines.push(`### ${capitalizeFirst(result.analyzer)}`);
    lines.push('');
    lines.push('```');
    for (const [key, value] of Object.entries(result.stats)) {
      lines.push(`${formatStatKey(key)}: ${value}`);
    }
    lines.push('```');
    lines.push('');
  }

  return lines.join('\n');
}

function countBySeverity(results: AnalysisResults, severity: string): number {
  return results.results.flatMap((r) => r.findings.filter((f) => f.severity === severity)).length;
}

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

function formatFindingMarkdown(finding: Finding): string {
  const icon = finding.severity === 'error' ? '❌' : finding.severity === 'warning' ? '⚠️' : 'ℹ️';
  const location = formatLocation(finding.file, finding.line, finding.column);

  return `- ${icon} **${finding.message}**\n  - Location: \`${location}\``;
}

function capitalizeFirst(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function formatStatKey(key: string): string {
  return key
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, (s) => s.toUpperCase())
    .trim();
}
