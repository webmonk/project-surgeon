import { basename, dirname, extname, relative, resolve, sep, posix } from 'node:path';

/**
 * Normalize path separators to forward slashes
 */
export function normalizePath(path: string): string {
  return path.split(sep).join(posix.sep);
}

/**
 * Get the file extension without the dot
 */
export function getExtension(filePath: string): string {
  const ext = extname(filePath);
  return ext.startsWith('.') ? ext.slice(1) : ext;
}

/**
 * Get the filename without extension
 */
export function getBasename(filePath: string): string {
  return basename(filePath, extname(filePath));
}

/**
 * Get the directory name
 */
export function getDirname(filePath: string): string {
  return dirname(filePath);
}

/**
 * Check if path is within a directory
 */
export function isWithinDirectory(filePath: string, directory: string): boolean {
  const relativePath = relative(directory, filePath);
  return !relativePath.startsWith('..') && !relativePath.startsWith(sep);
}

/**
 * Resolve a module specifier to a file path
 */
export function resolveModulePath(
  specifier: string,
  fromFile: string,
  rootDir: string
): string | null {
  // Skip external modules
  if (!specifier.startsWith('.') && !specifier.startsWith('/')) {
    return null;
  }

  const fromDir = dirname(fromFile);
  let resolved: string;

  if (specifier.startsWith('/')) {
    resolved = resolve(rootDir, specifier.slice(1));
  } else {
    resolved = resolve(fromDir, specifier);
  }

  return resolved;
}

/**
 * Get possible file paths for a module specifier
 * Handles extension resolution for TypeScript/JavaScript
 */
export function getPossiblePaths(basePath: string): string[] {
  const ext = extname(basePath);

  // If already has extension, also try the TypeScript equivalent
  if (ext) {
    const withoutExt = basePath.slice(0, -ext.length);

    // Handle .js -> .ts mapping (common in ESM TypeScript)
    if (ext === '.js') {
      return [
        basePath,
        `${withoutExt}.ts`,
        `${withoutExt}.tsx`,
        `${basePath}/index.ts`,
        `${basePath}/index.tsx`,
        `${basePath}/index.js`,
      ];
    }

    if (ext === '.mjs') {
      return [basePath, `${withoutExt}.mts`, `${basePath}/index.mts`, `${basePath}/index.mjs`];
    }

    return [basePath, `${basePath}/index.ts`, `${basePath}/index.tsx`, `${basePath}/index.js`];
  }

  // Try common extensions
  return [
    `${basePath}.ts`,
    `${basePath}.tsx`,
    `${basePath}.js`,
    `${basePath}.jsx`,
    `${basePath}.mts`,
    `${basePath}.mjs`,
    `${basePath}/index.ts`,
    `${basePath}/index.tsx`,
    `${basePath}/index.js`,
    `${basePath}/index.jsx`,
  ];
}
