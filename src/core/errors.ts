import chalk from 'chalk';

/**
 * Error context for better debugging
 */
export interface ErrorContext {
  file?: string;
  line?: number;
  column?: number;
  suggestion?: string;
  docs?: string;
  cause?: unknown;
}

/**
 * Base error class for all surgeon errors
 */
export class SurgeonError extends Error {
  public readonly context: ErrorContext;

  constructor(
    message: string,
    public readonly code: string,
    public readonly exitCode: number = 1,
    context: ErrorContext = {}
  ) {
    super(message);
    this.name = 'SurgeonError';
    this.context = context;
    Error.captureStackTrace(this, this.constructor);
  }
}

/**
 * Configuration-related errors
 */
export class ConfigError extends SurgeonError {
  constructor(message: string, context: ErrorContext = {}) {
    super(message, 'CONFIG_ERROR', 2, {
      suggestion: 'Run "surgeon init" to create a configuration file, or check your surgeon.config.js',
      docs: 'https://github.com/surgeon-cli/surgeon#configuration',
      ...context,
    });
    this.name = 'ConfigError';
  }
}

/**
 * Analysis-related errors
 */
export class AnalysisError extends SurgeonError {
  constructor(message: string, context: ErrorContext = {}) {
    super(message, 'ANALYSIS_ERROR', 1, context);
    this.name = 'AnalysisError';
  }
}

/**
 * File system errors
 */
export class FileSystemError extends SurgeonError {
  constructor(message: string, path: string, context: Omit<ErrorContext, 'file'> = {}) {
    super(message, 'FS_ERROR', 3, { file: path, ...context });
    this.name = 'FileSystemError';
  }
}

/**
 * Plugin-related errors
 */
export class PluginError extends SurgeonError {
  constructor(message: string, pluginName: string, context: ErrorContext = {}) {
    super(message, 'PLUGIN_ERROR', 4, {
      suggestion: `Check if the plugin "${pluginName}" is installed correctly`,
      ...context,
    });
    this.name = 'PluginError';
  }
}

/**
 * Git-related errors
 */
export class GitError extends SurgeonError {
  constructor(message: string, context: ErrorContext = {}) {
    super(message, 'GIT_ERROR', 5, {
      suggestion: 'Make sure you are in a git repository and git is installed',
      ...context,
    });
    this.name = 'GitError';
  }
}

/**
 * Timeout errors
 */
export class TimeoutError extends SurgeonError {
  constructor(operation: string, timeoutMs: number, context: ErrorContext = {}) {
    super(`Operation "${operation}" timed out after ${timeoutMs}ms`, 'TIMEOUT_ERROR', 6, {
      suggestion: 'Try reducing the number of files to analyze or increasing the timeout',
      ...context,
    });
    this.name = 'TimeoutError';
  }
}

/**
 * Format an error for user display with rich context
 */
export function formatError(error: unknown, verbose = false): string {
  const lines: string[] = [];

  if (error instanceof SurgeonError) {
    // Error header with code
    lines.push(chalk.red(`Error [${error.code}]: ${error.message}`));

    // File location if available
    if (error.context.file) {
      let location = chalk.cyan(error.context.file);
      if (error.context.line) {
        location += chalk.gray(`:${error.context.line}`);
        if (error.context.column) {
          location += chalk.gray(`:${error.context.column}`);
        }
      }
      lines.push(chalk.gray('  at ') + location);
    }

    // Suggestion
    if (error.context.suggestion) {
      lines.push('');
      lines.push(chalk.yellow('💡 Suggestion: ') + error.context.suggestion);
    }

    // Documentation link
    if (error.context.docs) {
      lines.push(chalk.gray('📚 Docs: ') + chalk.underline(error.context.docs));
    }

    // Cause (for verbose mode)
    if (verbose && error.context.cause) {
      lines.push('');
      lines.push(chalk.gray('Caused by:'));
      lines.push(chalk.gray('  ' + String(error.context.cause)));
    }

    return lines.join('\n');
  }

  if (error instanceof Error) {
    lines.push(chalk.red(`Error: ${error.message}`));
    if (verbose && error.stack) {
      lines.push(chalk.gray(error.stack));
    }
    return lines.join('\n');
  }

  return chalk.red(String(error));
}

/**
 * Format a simple error message (no colors)
 */
export function formatErrorPlain(error: unknown): string {
  if (error instanceof SurgeonError) {
    return `[${error.code}] ${error.message}`;
  }

  if (error instanceof Error) {
    return error.message;
  }

  return String(error);
}

/**
 * Get the exit code for an error
 */
export function getExitCode(error: unknown): number {
  if (error instanceof SurgeonError) {
    return error.exitCode;
  }
  return 1;
}

/**
 * Common error messages with helpful context
 */
export const ErrorMessages = {
  noFilesFound: (pattern: string): ConfigError =>
    new ConfigError(`No files found matching pattern: ${pattern}`, {
      suggestion: 'Check your "include" and "exclude" patterns in the configuration',
    }),

  configNotFound: (path: string): ConfigError =>
    new ConfigError(`Configuration file not found: ${path}`, {
      file: path,
      suggestion: 'Run "surgeon init" to create a configuration file',
    }),

  invalidConfig: (path: string, reason: string): ConfigError =>
    new ConfigError(`Invalid configuration in ${path}: ${reason}`, {
      file: path,
      suggestion: 'Check the configuration syntax and ensure all fields are valid',
    }),

  analyzerFailed: (name: string, reason: string): AnalysisError =>
    new AnalysisError(`Analyzer "${name}" failed: ${reason}`, {
      suggestion: `Try disabling the "${name}" analyzer or check your configuration`,
    }),

  fileReadFailed: (path: string, reason: string): FileSystemError =>
    new FileSystemError(`Failed to read file: ${reason}`, path, {
      suggestion: 'Check file permissions and ensure the file exists',
    }),

  fileWriteFailed: (path: string, reason: string): FileSystemError =>
    new FileSystemError(`Failed to write file: ${reason}`, path, {
      suggestion: 'Check file permissions and ensure the directory exists',
    }),

  pluginNotFound: (name: string): PluginError =>
    new PluginError(`Plugin not found: ${name}`, name, {
      suggestion: `Install the plugin with: npm install ${name}`,
    }),

  pluginLoadFailed: (name: string, reason: string): PluginError =>
    new PluginError(`Failed to load plugin "${name}": ${reason}`, name, {
      suggestion: 'Check the plugin exports a valid surgeon plugin',
    }),

  gitNotFound: (): GitError =>
    new GitError('Git is not installed or not in PATH', {
      suggestion: 'Install git: https://git-scm.com/downloads',
    }),

  notAGitRepo: (path: string): GitError =>
    new GitError(`Not a git repository: ${path}`, {
      file: path,
      suggestion: 'Initialize a git repository with: git init',
    }),
};
