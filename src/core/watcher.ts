import chokidar, { type FSWatcher } from 'chokidar';
import { EventEmitter } from 'node:events';
import type { SurgeonConfig } from '../types/index.js';

export interface WatcherOptions {
  config: SurgeonConfig;
  debounceMs?: number;
}

export interface WatcherEvents {
  change: (files: string[]) => void;
  ready: () => void;
  error: (error: Error) => void;
}

export class FileWatcher extends EventEmitter {
  private watcher: FSWatcher | null = null;
  private changedFiles: Set<string> = new Set();
  private debounceTimer: NodeJS.Timeout | null = null;
  private debounceMs: number;
  private config: SurgeonConfig;

  constructor(options: WatcherOptions) {
    super();
    this.config = options.config;
    this.debounceMs = options.debounceMs ?? 300;
  }

  start(): void {
    const patterns = this.config.include.map((pattern) => {
      const rootDir = this.config.rootDir;
      return pattern.startsWith('/') ? pattern : `${rootDir}/${pattern}`;
    });

    this.watcher = chokidar.watch(patterns, {
      ignored: [
        '**/node_modules/**',
        '**/.git/**',
        ...this.config.exclude,
      ],
      persistent: true,
      ignoreInitial: true,
      awaitWriteFinish: {
        stabilityThreshold: 100,
        pollInterval: 50,
      },
    });

    this.watcher.on('add', (path: string) => this.handleChange(path));
    this.watcher.on('change', (path: string) => this.handleChange(path));
    this.watcher.on('unlink', (path: string) => this.handleChange(path));

    this.watcher.on('ready', () => {
      this.emit('ready');
    });

    this.watcher.on('error', (error: unknown) => {
      this.emit('error', error instanceof Error ? error : new Error(String(error)));
    });
  }

  private handleChange(filePath: string): void {
    this.changedFiles.add(filePath);

    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }

    this.debounceTimer = setTimeout(() => {
      const files = Array.from(this.changedFiles);
      this.changedFiles.clear();
      this.emit('change', files);
    }, this.debounceMs);
  }

  async stop(): Promise<void> {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }
    if (this.watcher) {
      await this.watcher.close();
      this.watcher = null;
    }
  }
}

export function createWatcher(options: WatcherOptions): FileWatcher {
  return new FileWatcher(options);
}
