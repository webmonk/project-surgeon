import chalk from 'chalk';
import ora, { type Ora } from 'ora';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'silent';

const LOG_LEVELS: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
  silent: 4,
};

/**
 * Logger with colored output and spinner support
 */
class Logger {
  private level: LogLevel = 'info';
  private spinner: Ora | null = null;
  private quiet = false;

  /**
   * Set the minimum log level
   */
  setLevel(level: LogLevel): void {
    this.level = level;
  }

  /**
   * Enable quiet mode (suppresses info and below)
   */
  setQuiet(quiet: boolean): void {
    this.quiet = quiet;
    if (quiet) {
      this.level = 'warn';
    }
  }

  /**
   * Log a debug message
   */
  debug(message: string): void {
    if (this.shouldLog('debug')) {
      this.pauseSpinner(() => {
        console.log(chalk.gray(`[debug] ${message}`));
      });
    }
  }

  /**
   * Log an info message
   */
  info(message: string): void {
    if (this.shouldLog('info')) {
      this.pauseSpinner(() => {
        console.log(message);
      });
    }
  }

  /**
   * Log a success message
   */
  success(message: string): void {
    if (this.shouldLog('info')) {
      this.pauseSpinner(() => {
        console.log(chalk.green(`✔ ${message}`));
      });
    }
  }

  /**
   * Log a warning message
   */
  warn(message: string): void {
    if (this.shouldLog('warn')) {
      this.pauseSpinner(() => {
        console.log(chalk.yellow(`⚠ ${message}`));
      });
    }
  }

  /**
   * Log an error message
   */
  error(message: string | Error): void {
    const text = message instanceof Error ? message.message : message;
    this.pauseSpinner(() => {
      console.error(chalk.red(`✖ ${text}`));
    });
  }

  /**
   * Start a spinner with a message
   */
  startSpinner(text: string): void {
    if (this.quiet || LOG_LEVELS[this.level] > LOG_LEVELS['info']) {
      return;
    }
    this.spinner = ora(text).start();
  }

  /**
   * Update the spinner text
   */
  updateSpinner(text: string): void {
    if (this.spinner) {
      this.spinner.text = text;
    }
  }

  /**
   * Stop the spinner with success
   */
  succeedSpinner(text?: string): void {
    if (this.spinner) {
      this.spinner.succeed(text);
      this.spinner = null;
    }
  }

  /**
   * Stop the spinner with failure
   */
  failSpinner(text?: string): void {
    if (this.spinner) {
      this.spinner.fail(text);
      this.spinner = null;
    }
  }

  /**
   * Stop the spinner without status
   */
  stopSpinner(): void {
    if (this.spinner) {
      this.spinner.stop();
      this.spinner = null;
    }
  }

  /**
   * Print a blank line
   */
  newline(): void {
    if (this.shouldLog('info')) {
      console.log();
    }
  }

  /**
   * Print a horizontal rule
   */
  hr(): void {
    if (this.shouldLog('info')) {
      console.log(chalk.gray('━'.repeat(50)));
    }
  }

  private shouldLog(level: LogLevel): boolean {
    return LOG_LEVELS[level] >= LOG_LEVELS[this.level];
  }

  private pauseSpinner(fn: () => void): void {
    const wasSpinning = this.spinner?.isSpinning;
    if (wasSpinning) {
      this.spinner?.stop();
    }
    fn();
    if (wasSpinning && this.spinner) {
      this.spinner.start();
    }
  }
}

export const logger = new Logger();
