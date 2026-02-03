import { Project, SourceFile, SyntaxKind, type ImportDeclaration } from 'ts-morph';
import { resolve, dirname } from 'node:path';
import { existsSync } from 'node:fs';
import { getPossiblePaths } from './path.js';

/**
 * Create a ts-morph project for analysis
 */
export function createProject(_rootDir: string): Project {
  return new Project({
    skipAddingFilesFromTsConfig: true,
    compilerOptions: {
      allowJs: true,
      checkJs: false,
      noEmit: true,
      skipLibCheck: true,
    },
  });
}

/**
 * Add files to a ts-morph project
 */
export function addFilesToProject(project: Project, files: string[]): void {
  for (const file of files) {
    try {
      project.addSourceFileAtPath(file);
    } catch {
      // Skip files that can't be parsed
    }
  }
}

/**
 * Extracted import information
 */
export interface ImportInfo {
  /** The module specifier (e.g., './utils' or 'lodash') */
  moduleSpecifier: string;
  /** Resolved absolute path (null for external modules) */
  resolvedPath: string | null;
  /** Named imports (e.g., ['foo', 'bar'] for `import { foo, bar }`) */
  namedImports: string[];
  /** Default import name (e.g., 'React' for `import React from 'react'`) */
  defaultImport: string | null;
  /** Whether this is a namespace import (import * as X) */
  namespaceImport: string | null;
  /** Whether this is a side-effect import (import 'styles.css') */
  isSideEffect: boolean;
  /** Whether this is a type-only import */
  isTypeOnly: boolean;
  /** Line number of the import */
  line: number;
}

/**
 * Extract all imports from a source file
 */
export function extractImports(sourceFile: SourceFile, rootDir: string): ImportInfo[] {
  const imports: ImportInfo[] = [];
  const filePath = sourceFile.getFilePath();

  for (const importDecl of sourceFile.getImportDeclarations()) {
    const info = parseImportDeclaration(importDecl, filePath, rootDir);
    imports.push(info);
  }

  return imports;
}

function parseImportDeclaration(
  importDecl: ImportDeclaration,
  filePath: string,
  rootDir: string
): ImportInfo {
  const moduleSpecifier = importDecl.getModuleSpecifierValue();
  const namedImports: string[] = [];
  let defaultImport: string | null = null;
  let namespaceImport: string | null = null;

  // Get default import
  const defaultImportNode = importDecl.getDefaultImport();
  if (defaultImportNode) {
    defaultImport = defaultImportNode.getText();
  }

  // Get named imports
  const namedImportsNode = importDecl.getNamedImports();
  for (const named of namedImportsNode) {
    namedImports.push(named.getName());
  }

  // Get namespace import
  const namespaceImportNode = importDecl.getNamespaceImport();
  if (namespaceImportNode) {
    namespaceImport = namespaceImportNode.getText();
  }

  // Determine if side-effect only
  const isSideEffect = !defaultImport && namedImports.length === 0 && !namespaceImport;

  // Check if type-only
  const isTypeOnly = importDecl.isTypeOnly();

  // Resolve path for relative imports
  const resolvedPath = resolveImportPath(moduleSpecifier, filePath, rootDir);

  return {
    moduleSpecifier,
    resolvedPath,
    namedImports,
    defaultImport,
    namespaceImport,
    isSideEffect,
    isTypeOnly,
    line: importDecl.getStartLineNumber(),
  };
}

/**
 * Resolve an import specifier to an absolute file path
 */
export function resolveImportPath(
  specifier: string,
  fromFile: string,
  rootDir: string
): string | null {
  // Skip external modules
  if (!specifier.startsWith('.') && !specifier.startsWith('/')) {
    return null;
  }

  const fromDir = dirname(fromFile);
  let basePath: string;

  if (specifier.startsWith('/')) {
    basePath = resolve(rootDir, specifier.slice(1));
  } else {
    basePath = resolve(fromDir, specifier);
  }

  // Try possible paths with extensions
  const possiblePaths = getPossiblePaths(basePath);
  for (const path of possiblePaths) {
    if (existsSync(path)) {
      return path;
    }
  }

  return null;
}

/**
 * Extracted export information
 */
export interface ExportInfo {
  /** Name of the export */
  name: string;
  /** Whether this is the default export */
  isDefault: boolean;
  /** Whether this is a type-only export */
  isTypeOnly: boolean;
  /** Whether this is a re-export from another module */
  isReExport: boolean;
  /** Source module for re-exports */
  sourceModule?: string;
  /** Line number */
  line: number;
}

/**
 * Extract all exports from a source file
 */
export function extractExports(sourceFile: SourceFile): ExportInfo[] {
  const exports: ExportInfo[] = [];

  // Named exports (export const foo = ...)
  for (const exportDecl of sourceFile.getExportedDeclarations()) {
    const [name, declarations] = exportDecl;
    for (const decl of declarations) {
      exports.push({
        name,
        isDefault: name === 'default',
        isTypeOnly:
          decl.getKind() === SyntaxKind.TypeAliasDeclaration ||
          decl.getKind() === SyntaxKind.InterfaceDeclaration,
        isReExport: false,
        line: decl.getStartLineNumber(),
      });
    }
  }

  // Re-exports (export { foo } from './bar')
  for (const exportDecl of sourceFile.getExportDeclarations()) {
    const moduleSpecifier = exportDecl.getModuleSpecifierValue();

    if (moduleSpecifier) {
      const namedExports = exportDecl.getNamedExports();
      for (const named of namedExports) {
        exports.push({
          name: named.getName(),
          isDefault: false,
          isTypeOnly: exportDecl.isTypeOnly(),
          isReExport: true,
          sourceModule: moduleSpecifier,
          line: named.getStartLineNumber(),
        });
      }
    }
  }

  return exports;
}

/**
 * Get all function/method declarations with their line counts
 */
export interface FunctionInfo {
  name: string;
  lineCount: number;
  startLine: number;
  endLine: number;
}

export function extractFunctions(sourceFile: SourceFile): FunctionInfo[] {
  const functions: FunctionInfo[] = [];

  // Regular functions
  for (const func of sourceFile.getFunctions()) {
    const name = func.getName() ?? '<anonymous>';
    const startLine = func.getStartLineNumber();
    const endLine = func.getEndLineNumber();
    functions.push({
      name,
      lineCount: endLine - startLine + 1,
      startLine,
      endLine,
    });
  }

  // Arrow functions and methods in classes
  for (const classDecl of sourceFile.getClasses()) {
    for (const method of classDecl.getMethods()) {
      const name = `${classDecl.getName()}.${method.getName()}`;
      const startLine = method.getStartLineNumber();
      const endLine = method.getEndLineNumber();
      functions.push({
        name,
        lineCount: endLine - startLine + 1,
        startLine,
        endLine,
      });
    }
  }

  return functions;
}
