import { readFile } from 'node:fs/promises';

/**
 * Pattern for ignore comments
 * Matches: // surgeon-ignore-next-line [analyzer]
 *          // surgeon-ignore-file [analyzer]
 */
const IGNORE_NEXT_LINE_PATTERN = /\/\/\s*surgeon-ignore-next-line(?:\s+(\w+))?/;
const IGNORE_FILE_PATTERN = /\/\/\s*surgeon-ignore-file(?:\s+(\w+))?/;

/**
 * Parsed ignore directives for a file
 */
export interface IgnoreDirectives {
  /** Lines to ignore (1-indexed), mapped to analyzer name or '*' for all */
  ignoredLines: Map<number, string>;
  /** Whether to ignore entire file, with optional analyzer filter */
  ignoreFile: string | null;
}

/**
 * Parse ignore directives from file content
 */
export function parseIgnoreDirectives(content: string): IgnoreDirectives {
  const lines = content.split('\n');
  const ignoredLines = new Map<number, string>();
  let ignoreFile: string | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? '';

    // Check for file-level ignore (can appear anywhere, but typically at top)
    const fileMatch = line.match(IGNORE_FILE_PATTERN);
    if (fileMatch) {
      ignoreFile = fileMatch[1] ?? '*';
      continue;
    }

    // Check for next-line ignore
    const nextLineMatch = line.match(IGNORE_NEXT_LINE_PATTERN);
    if (nextLineMatch) {
      const analyzer = nextLineMatch[1] ?? '*';
      // Line numbers are 1-indexed, ignore the NEXT line
      ignoredLines.set(i + 2, analyzer);
    }
  }

  return { ignoredLines, ignoreFile };
}

/**
 * Parse ignore directives from a file path
 */
export async function parseIgnoreDirectivesFromFile(filePath: string): Promise<IgnoreDirectives> {
  try {
    const content = await readFile(filePath, 'utf-8');
    return parseIgnoreDirectives(content);
  } catch {
    return { ignoredLines: new Map(), ignoreFile: null };
  }
}

/**
 * Check if a specific line should be ignored for an analyzer
 */
export function isLineIgnored(
  directives: IgnoreDirectives,
  line: number,
  analyzerName: string
): boolean {
  const ignoredAnalyzer = directives.ignoredLines.get(line);
  if (!ignoredAnalyzer) {
    return false;
  }
  return ignoredAnalyzer === '*' || ignoredAnalyzer === analyzerName;
}

/**
 * Check if an entire file should be ignored for an analyzer
 */
export function isFileIgnored(directives: IgnoreDirectives, analyzerName: string): boolean {
  if (!directives.ignoreFile) {
    return false;
  }
  return directives.ignoreFile === '*' || directives.ignoreFile === analyzerName;
}

/**
 * Cache for parsed ignore directives
 */
const directivesCache = new Map<string, IgnoreDirectives>();

/**
 * Get ignore directives for a file (with caching)
 */
export async function getIgnoreDirectives(filePath: string): Promise<IgnoreDirectives> {
  if (directivesCache.has(filePath)) {
    return directivesCache.get(filePath)!;
  }

  const directives = await parseIgnoreDirectivesFromFile(filePath);
  directivesCache.set(filePath, directives);
  return directives;
}

/**
 * Clear the ignore directives cache
 */
export function clearIgnoreCache(): void {
  directivesCache.clear();
}
