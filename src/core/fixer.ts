import { readFile, writeFile, unlink, mkdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { Project } from 'ts-morph';
import type { Finding, AnalysisResults } from '../types/index.js';

export interface FixResult {
  fixed: boolean;
  action: 'removed-export' | 'deleted-file' | 'skipped';
  file: string;
  details?: string;
}

export interface FixOptions {
  dryRun?: boolean;
  backupDir?: string;
}

/**
 * Apply fixes for the given findings
 */
export async function applyFixes(
  results: AnalysisResults,
  options: FixOptions = {}
): Promise<FixResult[]> {
  const fixResults: FixResult[] = [];

  // Group findings by type
  const deadFiles = results.results
    .flatMap((r) => r.findings)
    .filter((f) => f.type === 'dead-file');

  const unusedExports = results.results
    .flatMap((r) => r.findings)
    .filter((f) => f.type === 'unused-export');

  // Handle dead files first (they might contain unused exports too)
  for (const finding of deadFiles) {
    const result = await fixDeadFile(finding, options);
    fixResults.push(result);
  }

  // Group unused exports by file
  const exportsByFile = new Map<string, Finding[]>();
  for (const finding of unusedExports) {
    // Skip if file was already deleted
    if (deadFiles.some((d) => d.file === finding.file)) {
      continue;
    }

    if (!exportsByFile.has(finding.file)) {
      exportsByFile.set(finding.file, []);
    }
    exportsByFile.get(finding.file)!.push(finding);
  }

  // Fix unused exports file by file
  for (const [file, findings] of exportsByFile) {
    const fileResults = await fixUnusedExports(file, findings, options);
    fixResults.push(...fileResults);
  }

  return fixResults;
}

/**
 * Delete a dead file
 */
async function fixDeadFile(
  finding: Finding,
  options: FixOptions
): Promise<FixResult> {
  const filePath = finding.file;

  if (options.dryRun) {
    return {
      fixed: false,
      action: 'deleted-file',
      file: filePath,
      details: 'Would delete file (dry run)',
    };
  }

  try {
    // Backup if requested
    if (options.backupDir) {
      await backupFile(filePath, options.backupDir);
    }

    await unlink(filePath);

    return {
      fixed: true,
      action: 'deleted-file',
      file: filePath,
      details: 'File deleted',
    };
  } catch (error) {
    return {
      fixed: false,
      action: 'skipped',
      file: filePath,
      details: `Failed to delete: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

/**
 * Remove unused exports from a file
 */
async function fixUnusedExports(
  filePath: string,
  findings: Finding[],
  options: FixOptions
): Promise<FixResult[]> {
  const results: FixResult[] = [];

  if (options.dryRun) {
    for (const finding of findings) {
      results.push({
        fixed: false,
        action: 'removed-export',
        file: filePath,
        details: `Would remove export "${finding.metadata?.exportName}" (dry run)`,
      });
    }
    return results;
  }

  try {
    // Backup if requested
    if (options.backupDir) {
      await backupFile(filePath, options.backupDir);
    }

    const project = new Project({
      compilerOptions: {
        allowJs: true,
        checkJs: false,
        noEmit: true,
      },
    });

    const sourceFile = project.addSourceFileAtPath(filePath);
    const exportNames = new Set(findings.map((f) => f.metadata?.exportName).filter(Boolean));

    // Handle named exports: export { foo, bar }
    for (const exportDecl of sourceFile.getExportDeclarations()) {
      for (const namedExport of exportDecl.getNamedExports()) {
        if (exportNames.has(namedExport.getName())) {
          // Remove just this export specifier
          namedExport.remove();
          results.push({
            fixed: true,
            action: 'removed-export',
            file: filePath,
            details: `Removed export specifier "${namedExport.getName()}"`,
          });
        }
      }
      // Remove empty export declarations
      if (exportDecl.getNamedExports().length === 0) {
        exportDecl.remove();
      }
    }

    // Handle exported functions
    for (const func of sourceFile.getFunctions()) {
      if (func.isExported() && exportNames.has(func.getName())) {
        if (func.isDefaultExport()) {
          func.setIsDefaultExport(false);
        }
        func.setIsExported(false);
        results.push({
          fixed: true,
          action: 'removed-export',
          file: filePath,
          details: `Removed export from function "${func.getName()}"`,
        });
      }
    }

    // Handle exported classes
    for (const cls of sourceFile.getClasses()) {
      if (cls.isExported() && exportNames.has(cls.getName())) {
        if (cls.isDefaultExport()) {
          cls.setIsDefaultExport(false);
        }
        cls.setIsExported(false);
        results.push({
          fixed: true,
          action: 'removed-export',
          file: filePath,
          details: `Removed export from class "${cls.getName()}"`,
        });
      }
    }

    // Handle exported variables
    for (const varStmt of sourceFile.getVariableStatements()) {
      if (varStmt.isExported()) {
        const declarations = varStmt.getDeclarations();
        const exportedNames = declarations.map((d) => d.getName());
        const hasUnusedExport = exportedNames.some((name) => exportNames.has(name));

        if (hasUnusedExport) {
          // If all exports in this statement are unused, remove export keyword
          if (exportedNames.every((name) => exportNames.has(name))) {
            varStmt.setIsExported(false);
            for (const name of exportedNames) {
              results.push({
                fixed: true,
                action: 'removed-export',
                file: filePath,
                details: `Removed export from variable "${name}"`,
              });
            }
          }
        }
      }
    }

    // Handle exported interfaces and types
    for (const iface of sourceFile.getInterfaces()) {
      if (iface.isExported() && exportNames.has(iface.getName())) {
        iface.setIsExported(false);
        results.push({
          fixed: true,
          action: 'removed-export',
          file: filePath,
          details: `Removed export from interface "${iface.getName()}"`,
        });
      }
    }

    for (const typeAlias of sourceFile.getTypeAliases()) {
      if (typeAlias.isExported() && exportNames.has(typeAlias.getName())) {
        typeAlias.setIsExported(false);
        results.push({
          fixed: true,
          action: 'removed-export',
          file: filePath,
          details: `Removed export from type "${typeAlias.getName()}"`,
        });
      }
    }

    // Save changes
    await sourceFile.save();
  } catch (error) {
    results.push({
      fixed: false,
      action: 'skipped',
      file: filePath,
      details: `Failed to fix: ${error instanceof Error ? error.message : String(error)}`,
    });
  }

  return results;
}

/**
 * Create a backup of a file before modifying
 */
async function backupFile(filePath: string, backupDir: string): Promise<void> {
  const content = await readFile(filePath, 'utf-8');
  const backupPath = join(backupDir, filePath.replace(/^\//, ''));

  await mkdir(dirname(backupPath), { recursive: true });
  await writeFile(backupPath, content, 'utf-8');
}
