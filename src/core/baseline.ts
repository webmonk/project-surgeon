import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import type { AnalysisResults, Finding } from '../types/index.js';

const BASELINE_FILENAME = 'baseline.json';

export interface Baseline {
  /** Timestamp when baseline was created */
  createdAt: string;
  /** List of finding fingerprints that are considered known */
  fingerprints: string[];
  /** Original analysis results for reference */
  results?: AnalysisResults;
}

export interface BaselineComparison {
  /** Findings that are new (not in baseline) */
  newFindings: Finding[];
  /** Findings that were in baseline but are now fixed */
  fixedFindings: Finding[];
  /** Findings that are unchanged from baseline */
  unchangedFindings: Finding[];
  /** Total new issues count */
  newCount: number;
  /** Total fixed issues count */
  fixedCount: number;
}

/**
 * Generate a unique fingerprint for a finding
 * Based on file, type, and position
 */
export function generateFingerprint(finding: Finding): string {
  const parts = [
    finding.type,
    finding.file,
    finding.line?.toString() ?? '0',
  ];

  // Add specific metadata to make fingerprint more unique
  if (finding.metadata?.exportName) {
    parts.push(finding.metadata.exportName);
  }
  if (finding.metadata?.variableName) {
    parts.push(finding.metadata.variableName);
  }
  if (finding.metadata?.functionName) {
    parts.push(finding.metadata.functionName);
  }
  if (finding.metadata?.cyclePath) {
    parts.push(finding.metadata.cyclePath.join('->'));
  }

  return parts.join(':');
}

/**
 * Save current results as a baseline
 */
export async function saveBaseline(
  results: AnalysisResults,
  outputDir: string
): Promise<string> {
  const baselinePath = join(outputDir, BASELINE_FILENAME);

  const allFindings = results.results.flatMap((r) => r.findings);
  const fingerprints = allFindings.map(generateFingerprint);

  const baseline: Baseline = {
    createdAt: new Date().toISOString(),
    fingerprints,
    results,
  };

  await mkdir(dirname(baselinePath), { recursive: true });
  await writeFile(baselinePath, JSON.stringify(baseline, null, 2), 'utf-8');

  return baselinePath;
}

/**
 * Load a baseline from disk
 */
export async function loadBaseline(outputDir: string): Promise<Baseline | null> {
  const baselinePath = join(outputDir, BASELINE_FILENAME);

  try {
    await access(baselinePath);
    const content = await readFile(baselinePath, 'utf-8');
    return JSON.parse(content) as Baseline;
  } catch {
    return null;
  }
}

/**
 * Compare current results against a baseline
 */
export function compareWithBaseline(
  results: AnalysisResults,
  baseline: Baseline
): BaselineComparison {
  const baselineSet = new Set(baseline.fingerprints);
  const allFindings = results.results.flatMap((r) => r.findings);
  const currentFingerprints = new Map<string, Finding>();

  // Build map of current findings
  for (const finding of allFindings) {
    const fp = generateFingerprint(finding);
    currentFingerprints.set(fp, finding);
  }

  const newFindings: Finding[] = [];
  const unchangedFindings: Finding[] = [];
  const fixedFindings: Finding[] = [];

  // Categorize current findings
  for (const finding of allFindings) {
    const fp = generateFingerprint(finding);
    if (baselineSet.has(fp)) {
      unchangedFindings.push(finding);
    } else {
      newFindings.push(finding);
    }
  }

  // Find fixed findings (in baseline but not in current)
  if (baseline.results) {
    const baselineFindings = baseline.results.results.flatMap((r) => r.findings);
    for (const finding of baselineFindings) {
      const fp = generateFingerprint(finding);
      if (!currentFingerprints.has(fp)) {
        fixedFindings.push(finding);
      }
    }
  }

  return {
    newFindings,
    fixedFindings,
    unchangedFindings,
    newCount: newFindings.length,
    fixedCount: fixedFindings.length,
  };
}

/**
 * Filter results to only include new findings (not in baseline)
 */
export function filterNewFindings(
  results: AnalysisResults,
  baseline: Baseline
): AnalysisResults {
  const comparison = compareWithBaseline(results, baseline);
  const newFindingsSet = new Set(comparison.newFindings.map(generateFingerprint));

  return {
    ...results,
    results: results.results.map((r) => ({
      ...r,
      findings: r.findings.filter((f) => newFindingsSet.has(generateFingerprint(f))),
    })),
    totalFindings: comparison.newCount,
    hasErrors: comparison.newFindings.some((f) => f.severity === 'error'),
    hasWarnings: comparison.newFindings.some((f) => f.severity === 'warning'),
  };
}
