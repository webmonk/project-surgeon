import chalk from 'chalk';
import type { Severity } from '../types/index.js';

/**
 * Format a file path for display (truncate if too long)
 */
export function formatPath(path: string, maxLength = 60): string {
  if (path.length <= maxLength) {
    return path;
  }

  const parts = path.split('/');
  let result = parts.pop() ?? '';

  while (parts.length > 0 && result.length < maxLength - 4) {
    const part = parts.pop();
    if (part) {
      result = `${part}/${result}`;
    }
  }

  if (parts.length > 0) {
    result = `.../${result}`;
  }

  return result;
}

/**
 * Format a file location (path:line:column)
 */
export function formatLocation(file: string, line?: number, column?: number): string {
  let result = file;
  if (line !== undefined) {
    result += `:${line}`;
    if (column !== undefined) {
      result += `:${column}`;
    }
  }
  return result;
}

/**
 * Format a duration in milliseconds
 */
export function formatDuration(ms: number): string {
  if (ms < 1000) {
    return `${ms}ms`;
  }
  if (ms < 60000) {
    return `${(ms / 1000).toFixed(1)}s`;
  }
  const minutes = Math.floor(ms / 60000);
  const seconds = Math.round((ms % 60000) / 1000);
  return `${minutes}m ${seconds}s`;
}

/**
 * Format a number with thousands separator
 */
export function formatNumber(n: number): string {
  return n.toLocaleString('en-US');
}

/**
 * Format a count with singular/plural label
 */
export function formatCount(count: number, singular: string, plural?: string): string {
  const label = count === 1 ? singular : (plural ?? `${singular}s`);
  return `${formatNumber(count)} ${label}`;
}

/**
 * Get the color function for a severity level
 */
export function getSeverityColor(severity: Severity): typeof chalk.red {
  switch (severity) {
    case 'error':
      return chalk.red;
    case 'warning':
      return chalk.yellow;
    case 'info':
      return chalk.blue;
  }
}

/**
 * Get the icon for a severity level
 */
export function getSeverityIcon(severity: Severity): string {
  switch (severity) {
    case 'error':
      return '✖';
    case 'warning':
      return '⚠';
    case 'info':
      return 'ℹ';
  }
}

/**
 * Pad a string to a fixed width
 */
export function padRight(str: string, width: number): string {
  return str.padEnd(width);
}

/**
 * Pad a string to a fixed width (left)
 */
export function padLeft(str: string, width: number): string {
  return str.padStart(width);
}

/**
 * Indent a string
 */
export function indent(str: string, spaces = 2): string {
  const prefix = ' '.repeat(spaces);
  return str
    .split('\n')
    .map((line) => prefix + line)
    .join('\n');
}

/**
 * Truncate a string with ellipsis
 */
export function truncate(str: string, maxLength: number): string {
  if (str.length <= maxLength) {
    return str;
  }
  return str.slice(0, maxLength - 3) + '...';
}
