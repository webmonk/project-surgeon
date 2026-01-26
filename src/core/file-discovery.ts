import fg from 'fast-glob';
import { resolve, relative } from 'node:path';
import type { SurgeonConfig } from '../types/index.js';
import { FileSystemError } from './errors.js';

export interface DiscoveryResult {
  /** Absolute paths to discovered files */
  files: string[];
  /** Number of files found */
  count: number;
}

/**
 * Discover files matching the include/exclude patterns
 */
export async function discoverFiles(config: SurgeonConfig): Promise<DiscoveryResult> {
  try {
    const files = await fg(config.include, {
      cwd: config.rootDir,
      ignore: config.exclude,
      absolute: true,
      onlyFiles: true,
      followSymbolicLinks: false,
      dot: false,
    });

    // Sort files for deterministic output
    files.sort((a, b) => a.localeCompare(b));

    return {
      files,
      count: files.length,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new FileSystemError(`Failed to discover files: ${message}`, config.rootDir);
  }
}

/**
 * Get relative path from root directory
 */
export function getRelativePath(absolutePath: string, rootDir: string): string {
  return relative(rootDir, absolutePath);
}

/**
 * Get absolute path from root directory
 */
export function getAbsolutePath(relativePath: string, rootDir: string): string {
  return resolve(rootDir, relativePath);
}

/**
 * Check if a file path matches any of the given patterns
 */
export async function matchesPatterns(
  filePath: string,
  patterns: string[],
  rootDir: string
): Promise<boolean> {
  const relativePath = getRelativePath(filePath, rootDir);

  for (const pattern of patterns) {
    const matches = await fg(pattern, {
      cwd: rootDir,
      absolute: false,
    });

    if (matches.includes(relativePath)) {
      return true;
    }
  }

  return false;
}

/**
 * Filter files by extension
 */
export function filterByExtension(files: string[], extensions: string[]): string[] {
  const extSet = new Set(extensions.map((e) => (e.startsWith('.') ? e : `.${e}`)));
  return files.filter((file) => {
    const ext = file.substring(file.lastIndexOf('.'));
    return extSet.has(ext);
  });
}
