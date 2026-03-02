import { writeFile, mkdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import type { Reporter, AnalysisResults, SurgeonConfig } from '../types/index.js';
import { logger } from '../core/logger.js';

/**
 * Reporter that outputs a JSON report file
 */
export const jsonReporter: Reporter = {
  name: 'json',
  format: 'json',

  async generate(results: AnalysisResults, config: SurgeonConfig): Promise<void> {
    const outputPath = join(config.rootDir, config.outputDir, 'report.json');

    // Ensure output directory exists
    await mkdir(dirname(outputPath), { recursive: true });

    const content = JSON.stringify(results, null, 2);

    await writeFile(outputPath, content, 'utf-8');
    logger.success(`Report written to ${outputPath}`);
  },
};

/**
 * Output JSON directly to stdout (for --json flag)
 */
export function printJsonResults(results: AnalysisResults): void {
  console.log(JSON.stringify(results, null, 2));
}
