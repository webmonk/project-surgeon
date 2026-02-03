import type { Analyzer, AnalysisContext, AnalyzerResult, Finding } from '../types/index.js';
import { getRelativePath } from '../core/file-discovery.js';
import {
  createProject,
  addFilesToProject,
  extractImports,
  extractExports,
  resolveImportPath,
  type ExportInfo,
} from '../utils/ast.js';
import { getIgnoreDirectives, isFileIgnored, isLineIgnored } from '../utils/ignore.js';

interface FileAnalysis {
  path: string;
  exports: ExportInfo[];
  isImported: boolean;
  importedExports: Set<string>;
}

/**
 * Analyzer that detects unused files and exports
 */
export const deadcodeAnalyzer: Analyzer = {
  name: 'deadcode',
  description: 'Detect unused files and exports',

  async analyze(context: AnalysisContext): Promise<AnalyzerResult> {
    const startTime = Date.now();
    const findings: Finding[] = [];
    const { config, files, rootDir } = context;

    // Build the project
    const project = createProject(rootDir);
    addFilesToProject(project, files);

    // Analyze all files
    const fileAnalyses = new Map<string, FileAnalysis>();

    // First pass: collect all exports
    for (const sourceFile of project.getSourceFiles()) {
      const filePath = sourceFile.getFilePath();
      const exports = extractExports(sourceFile);

      fileAnalyses.set(filePath, {
        path: filePath,
        exports,
        isImported: false,
        importedExports: new Set(),
      });
    }

    // Second pass: mark imported files and exports
    for (const sourceFile of project.getSourceFiles()) {
      const imports = extractImports(sourceFile, rootDir);

      for (const imp of imports) {
        if (!imp.resolvedPath) continue;

        const targetAnalysis = fileAnalyses.get(imp.resolvedPath);
        if (!targetAnalysis) continue;

        // Mark file as imported (including type-only imports)
        targetAnalysis.isImported = true;

        // Mark specific exports as used
        if (imp.defaultImport) {
          targetAnalysis.importedExports.add('default');
        }

        for (const named of imp.namedImports) {
          targetAnalysis.importedExports.add(named);
        }

        // Namespace imports use all exports
        if (imp.namespaceImport) {
          for (const exp of targetAnalysis.exports) {
            targetAnalysis.importedExports.add(exp.name);
          }
        }

        // Side-effect imports count as using the file
        if (imp.isSideEffect) {
          targetAnalysis.isImported = true;
        }
      }

      // Also check re-exports - they count as using exports from source module
      const fileExports = extractExports(sourceFile);
      for (const exp of fileExports) {
        if (exp.isReExport && exp.sourceModule) {
          // Resolve the source module
          const resolvedSource = resolveReExportSource(
            exp.sourceModule,
            sourceFile.getFilePath(),
            rootDir
          );
          if (resolvedSource) {
            const sourceAnalysis = fileAnalyses.get(resolvedSource);
            if (sourceAnalysis) {
              sourceAnalysis.isImported = true;
              sourceAnalysis.importedExports.add(exp.name);
            }
          }
        }
      }
    }

    // Get entry points from config
    const configuredEntryPoints = new Set(config.analyzers.deadcode.entryPoints ?? []);

    // Generate findings
    let deadFileId = 0;
    let unusedExportId = 0;

    for (const [filePath, analysis] of fileAnalyses) {
      const relativePath = getRelativePath(filePath, rootDir);

      // Check for ignore directives
      const ignoreDirectives = await getIgnoreDirectives(filePath);
      if (isFileIgnored(ignoreDirectives, 'deadcode')) {
        continue;
      }

      // Check if file is an entry point (index files, main files, etc.)
      const isEntryPoint = isFileEntryPoint(relativePath, configuredEntryPoints);

      // Check if file is a library entry point (exports are public API)
      const isLibraryEntry = isLibraryEntryPoint(relativePath, configuredEntryPoints);

      // Dead file detection
      if (!analysis.isImported && !isEntryPoint) {
        // Check for line-level ignore (use line 1 for file-level findings)
        if (!isLineIgnored(ignoreDirectives, 1, 'deadcode')) {
          deadFileId++;
          findings.push({
            id: `deadcode-file-${deadFileId}`,
            type: 'dead-file',
            severity: 'warning',
            message: `File is not imported anywhere`,
            file: relativePath,
          });
        }
        // Skip export analysis for dead files
        continue;
      }

      // Skip export analysis for library entry points (all exports are public API)
      if (isLibraryEntry) {
        continue;
      }

      // Unused export detection
      for (const exp of analysis.exports) {
        // Skip type-only exports (they might be used via type imports)
        if (exp.isTypeOnly) continue;

        // Skip re-exports (they're just forwarding)
        if (exp.isReExport) continue;

        // Skip default exports in entry points
        if (exp.isDefault && isEntryPoint) continue;

        // Check for line-level ignore
        if (isLineIgnored(ignoreDirectives, exp.line, 'deadcode')) {
          continue;
        }

        if (!analysis.importedExports.has(exp.name)) {
          unusedExportId++;
          findings.push({
            id: `deadcode-export-${unusedExportId}`,
            type: 'unused-export',
            severity: 'warning',
            message: `Export "${exp.name}" is not used`,
            file: relativePath,
            line: exp.line,
            metadata: {
              exportName: exp.name,
            },
          });
        }
      }
    }

    return {
      analyzer: this.name,
      findings,
      stats: {
        filesAnalyzed: files.length,
        deadFiles: findings.filter((f) => f.type === 'dead-file').length,
        unusedExports: findings.filter((f) => f.type === 'unused-export').length,
      },
      duration: Date.now() - startTime,
    };
  },
};

/**
 * Check if a file is an entry point (won't be flagged as dead file)
 */
function isFileEntryPoint(relativePath: string, configuredEntryPoints: Set<string>): boolean {
  // Configured entry points
  if (configuredEntryPoints.has(relativePath)) {
    return true;
  }

  // Common entry point patterns
  const entryPointPatterns = [
    /^index\.[jt]sx?$/,
    /^src\/index\.[jt]sx?$/,
    /^main\.[jt]sx?$/,
    /^src\/main\.[jt]sx?$/,
    /^app\.[jt]sx?$/,
    /^src\/app\.[jt]sx?$/,
    /\/index\.[jt]sx?$/,
  ];

  return entryPointPatterns.some((pattern) => pattern.test(relativePath));
}

/**
 * Check if a file is a library entry point (exports are public API, not dead code)
 * This includes barrel files (index.ts) which aggregate exports for their directory
 */
function isLibraryEntryPoint(relativePath: string, configuredEntryPoints: Set<string>): boolean {
  // Configured entry points are library entry points
  if (configuredEntryPoints.has(relativePath)) {
    return true;
  }

  // All index files are barrel files - their exports are intentional public API
  if (/\/index\.[jt]sx?$/.test(relativePath) || /^index\.[jt]sx?$/.test(relativePath)) {
    return true;
  }

  return false;
}

/**
 * Resolve a re-export source module to an absolute file path
 */
function resolveReExportSource(
  sourceModule: string,
  fromFile: string,
  rootDir: string
): string | null {
  return resolveImportPath(sourceModule, fromFile, rootDir);
}
