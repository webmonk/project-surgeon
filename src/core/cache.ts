import { readFile, writeFile, mkdir, stat, access } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import type { AnalysisResults } from '../types/index.js';

const CACHE_VERSION = '1';

export interface CacheEntry {
  version: string;
  timestamp: string;
  fileHashes: Record<string, string>;
  results: AnalysisResults;
}

export interface CacheOptions {
  cacheDir: string;
  enabled?: boolean;
}

/**
 * Generate a hash for file contents
 */
export function hashFile(content: string): string {
  return createHash('md5').update(content).digest('hex');
}

/**
 * Generate cache key from file hashes
 */
export function generateCacheKey(fileHashes: Record<string, string>): string {
  const sorted = Object.entries(fileHashes)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([path, hash]) => `${path}:${hash}`)
    .join('\n');

  return createHash('sha256').update(sorted).digest('hex').substring(0, 16);
}

/**
 * Get file hashes for all files
 */
export async function getFileHashes(files: string[]): Promise<Record<string, string>> {
  const hashes: Record<string, string> = {};

  await Promise.all(
    files.map(async (file) => {
      try {
        const content = await readFile(file, 'utf-8');
        hashes[file] = hashFile(content);
      } catch {
        // File might have been deleted, skip it
      }
    })
  );

  return hashes;
}

/**
 * Check if cache is valid (all files unchanged)
 */
export function isCacheValid(
  cached: CacheEntry,
  currentHashes: Record<string, string>
): boolean {
  // Check version
  if (cached.version !== CACHE_VERSION) {
    return false;
  }

  // Check if all files match
  const cachedFiles = Object.keys(cached.fileHashes);
  const currentFiles = Object.keys(currentHashes);

  // Check same file count
  if (cachedFiles.length !== currentFiles.length) {
    return false;
  }

  // Check each file hash
  for (const file of currentFiles) {
    if (cached.fileHashes[file] !== currentHashes[file]) {
      return false;
    }
  }

  return true;
}

/**
 * Save analysis results to cache
 */
export async function saveCache(
  cacheDir: string,
  fileHashes: Record<string, string>,
  results: AnalysisResults
): Promise<void> {
  const cacheKey = generateCacheKey(fileHashes);
  const cachePath = join(cacheDir, `${cacheKey}.json`);

  const entry: CacheEntry = {
    version: CACHE_VERSION,
    timestamp: new Date().toISOString(),
    fileHashes,
    results,
  };

  await mkdir(dirname(cachePath), { recursive: true });
  await writeFile(cachePath, JSON.stringify(entry), 'utf-8');
}

/**
 * Load analysis results from cache
 */
export async function loadCache(
  cacheDir: string,
  fileHashes: Record<string, string>
): Promise<AnalysisResults | null> {
  const cacheKey = generateCacheKey(fileHashes);
  const cachePath = join(cacheDir, `${cacheKey}.json`);

  try {
    await access(cachePath);
    const content = await readFile(cachePath, 'utf-8');
    const entry = JSON.parse(content) as CacheEntry;

    if (isCacheValid(entry, fileHashes)) {
      return entry.results;
    }
  } catch {
    // Cache miss
  }

  return null;
}

/**
 * Get last modified time for a file
 */
export async function getFileModTime(file: string): Promise<number> {
  try {
    const stats = await stat(file);
    return stats.mtimeMs;
  } catch {
    return 0;
  }
}

/**
 * Check if any files have been modified since a given timestamp
 */
export async function hasFilesChanged(
  files: string[],
  since: number
): Promise<boolean> {
  for (const file of files) {
    const modTime = await getFileModTime(file);
    if (modTime > since) {
      return true;
    }
  }
  return false;
}
