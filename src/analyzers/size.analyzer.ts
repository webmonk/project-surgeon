import { readFile } from 'node:fs/promises';
import type { Analyzer, AnalysisContext, AnalyzerResult, Finding } from '../types/index.js';
import { getRelativePath } from '../core/file-discovery.js';
import { createProject, addFilesToProject, extractFunctions } from '../utils/ast.js';
import { getIgnoreDirectives, isFileIgnored, isLineIgnored } from '../utils/ignore.js';

/**
 * Analyzer that detects oversized files and functions
 */
export const sizeAnalyzer: Analyzer = {
  name: 'size',
  description: 'Detect files and functions that exceed size thresholds',

  async analyze(context: AnalysisContext): Promise<AnalyzerResult> {
    const startTime = Date.now();
    const findings: Finding[] = [];
    const { config, files, rootDir } = context;

    const maxFileLines = config.analyzers.size.maxFileLines ?? config.maxFileLines;
    const maxFunctionLines = config.analyzers.size.maxFunctionLines ?? config.maxFunctionLines;

    let filesAnalyzed = 0;
    let functionsAnalyzed = 0;

    // Check file sizes
    for (const file of files) {
      try {
        const content = await readFile(file, 'utf-8');
        const lines = content.split('\n').length;
        filesAnalyzed++;

        // Check for ignore directives
        const ignoreDirectives = await getIgnoreDirectives(file);
        if (isFileIgnored(ignoreDirectives, 'size')) {
          continue;
        }

        if (lines > maxFileLines) {
          findings.push({
            id: `size-file-${filesAnalyzed}`,
            type: 'large-file',
            severity: 'warning',
            message: `File has ${lines} lines (threshold: ${maxFileLines})`,
            file: getRelativePath(file, rootDir),
            metadata: {
              actualLines: lines,
              threshold: maxFileLines,
            },
          });
        }
      } catch {
        context.debug(`Could not read file: ${file}`);
      }
    }

    // Check function sizes using AST
    const project = createProject(rootDir);
    addFilesToProject(project, files);

    for (const sourceFile of project.getSourceFiles()) {
      const filePath = sourceFile.getFilePath();

      // Check for ignore directives
      const ignoreDirectives = await getIgnoreDirectives(filePath);
      if (isFileIgnored(ignoreDirectives, 'size')) {
        continue;
      }

      const functions = extractFunctions(sourceFile);

      for (const func of functions) {
        functionsAnalyzed++;

        // Check for line-level ignore on the function start line
        if (isLineIgnored(ignoreDirectives, func.startLine, 'size')) {
          continue;
        }

        if (func.lineCount > maxFunctionLines) {
          findings.push({
            id: `size-func-${functionsAnalyzed}`,
            type: 'large-function',
            severity: 'warning',
            message: `Function "${func.name}" has ${func.lineCount} lines (threshold: ${maxFunctionLines})`,
            file: getRelativePath(filePath, rootDir),
            line: func.startLine,
            metadata: {
              actualLines: func.lineCount,
              threshold: maxFunctionLines,
            },
          });
        }
      }
    }

    return {
      analyzer: this.name,
      findings,
      stats: {
        filesAnalyzed,
        functionsAnalyzed,
        largeFiles: findings.filter((f) => f.type === 'large-file').length,
        largeFunctions: findings.filter((f) => f.type === 'large-function').length,
      },
      duration: Date.now() - startTime,
    };
  },
};
