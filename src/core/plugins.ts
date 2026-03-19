import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { existsSync } from 'node:fs';
import type { Analyzer, Reporter, SurgeonConfig } from '../types/index.js';
import { logger } from './logger.js';

export interface SurgeonPlugin {
  name: string;
  version?: string;
  analyzers?: Analyzer[];
  reporters?: Reporter[];
  setup?: (config: SurgeonConfig) => Promise<void> | void;
}

export interface PluginModule {
  default?: SurgeonPlugin;
  plugin?: SurgeonPlugin;
}

export interface LoadedPlugins {
  analyzers: Analyzer[];
  reporters: Reporter[];
  names: string[];
}

/**
 * Load plugins from configuration
 */
export async function loadPlugins(
  config: SurgeonConfig,
  pluginNames: string[]
): Promise<LoadedPlugins> {
  const analyzers: Analyzer[] = [];
  const reporters: Reporter[] = [];
  const names: string[] = [];

  for (const pluginName of pluginNames) {
    try {
      const plugin = await loadPlugin(pluginName, config.rootDir);

      if (plugin) {
        names.push(plugin.name);

        // Run setup if provided
        if (plugin.setup) {
          await plugin.setup(config);
        }

        // Register analyzers
        if (plugin.analyzers) {
          for (const analyzer of plugin.analyzers) {
            logger.debug(`Loaded analyzer: ${analyzer.name} (from ${plugin.name})`);
            analyzers.push(analyzer);
          }
        }

        // Register reporters
        if (plugin.reporters) {
          for (const reporter of plugin.reporters) {
            logger.debug(`Loaded reporter: ${reporter.name} (from ${plugin.name})`);
            reporters.push(reporter);
          }
        }

        logger.success(`Loaded plugin: ${plugin.name}`);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      logger.warn(`Failed to load plugin "${pluginName}": ${message}`);
    }
  }

  return { analyzers, reporters, names };
}

/**
 * Load a single plugin by name or path
 */
async function loadPlugin(
  nameOrPath: string,
  rootDir: string
): Promise<SurgeonPlugin | null> {
  let modulePath: string;

  // Check if it's a local path
  if (nameOrPath.startsWith('./') || nameOrPath.startsWith('/')) {
    modulePath = resolve(rootDir, nameOrPath);
  } else if (nameOrPath.startsWith('surgeon-plugin-')) {
    // Standard plugin naming convention
    modulePath = nameOrPath;
  } else {
    // Try with plugin prefix
    modulePath = `surgeon-plugin-${nameOrPath}`;
  }

  try {
    // Try to resolve the module
    let resolvedPath: string;

    if (modulePath.startsWith('/')) {
      // Absolute path
      resolvedPath = modulePath;
      if (!existsSync(resolvedPath)) {
        // Try with .js extension
        resolvedPath = `${modulePath}.js`;
      }
    } else {
      // Node module - try to require.resolve it
      try {
        // For npm packages, try importing directly
        const module = await import(modulePath) as PluginModule;
        return extractPlugin(module);
      } catch {
        // Try with the original name (without prefix)
        const module = await import(nameOrPath) as PluginModule;
        return extractPlugin(module);
      }
    }

    // Load as file path
    const fileUrl = pathToFileURL(resolvedPath).href;
    const module = await import(fileUrl) as PluginModule;
    return extractPlugin(module);
  } catch (error) {
    throw new Error(`Cannot find plugin "${nameOrPath}"`);
  }
}

/**
 * Extract plugin from module exports
 */
function extractPlugin(module: PluginModule): SurgeonPlugin | null {
  if (module.default && isValidPlugin(module.default)) {
    return module.default;
  }

  if (module.plugin && isValidPlugin(module.plugin)) {
    return module.plugin;
  }

  return null;
}

/**
 * Validate plugin structure
 */
function isValidPlugin(obj: unknown): obj is SurgeonPlugin {
  if (typeof obj !== 'object' || obj === null) {
    return false;
  }

  const plugin = obj as SurgeonPlugin;

  if (typeof plugin.name !== 'string') {
    return false;
  }

  // Must have at least one of analyzers or reporters
  if (!plugin.analyzers && !plugin.reporters) {
    return false;
  }

  // Validate analyzers if present
  if (plugin.analyzers) {
    if (!Array.isArray(plugin.analyzers)) {
      return false;
    }
    for (const analyzer of plugin.analyzers) {
      if (!isValidAnalyzer(analyzer)) {
        return false;
      }
    }
  }

  // Validate reporters if present
  if (plugin.reporters) {
    if (!Array.isArray(plugin.reporters)) {
      return false;
    }
    for (const reporter of plugin.reporters) {
      if (!isValidReporter(reporter)) {
        return false;
      }
    }
  }

  return true;
}

/**
 * Validate analyzer structure
 */
function isValidAnalyzer(obj: unknown): obj is Analyzer {
  if (typeof obj !== 'object' || obj === null) {
    return false;
  }

  const analyzer = obj as Analyzer;

  return (
    typeof analyzer.name === 'string' &&
    typeof analyzer.description === 'string' &&
    typeof analyzer.analyze === 'function'
  );
}

/**
 * Validate reporter structure
 */
function isValidReporter(obj: unknown): obj is Reporter {
  if (typeof obj !== 'object' || obj === null) {
    return false;
  }

  const reporter = obj as Reporter;

  return (
    typeof reporter.name === 'string' &&
    typeof reporter.format === 'string' &&
    typeof reporter.generate === 'function'
  );
}

/**
 * Create a plugin template
 */
export function generatePluginTemplate(): string {
  return `/**
 * Example Surgeon plugin
 *
 * To use this plugin, add it to your surgeon.config.js:
 * plugins: ['./my-plugin.js']
 */

/** @type {import('surgeon-cli').SurgeonPlugin} */
export default {
  name: 'my-custom-plugin',
  version: '1.0.0',

  // Optional: setup function called when plugin is loaded
  async setup(config) {
    console.log('Plugin loaded with config:', config.rootDir);
  },

  // Custom analyzers
  analyzers: [
    {
      name: 'my-analyzer',
      description: 'My custom analyzer',

      async analyze(context) {
        const findings = [];

        // Example: find files with TODOs
        for (const file of context.files) {
          const { readFile } = await import('node:fs/promises');
          const content = await readFile(file, 'utf-8');
          const lines = content.split('\\n');

          lines.forEach((line, index) => {
            if (line.includes('TODO:')) {
              findings.push({
                id: \`todo-\${findings.length + 1}\`,
                type: 'todo-comment',
                severity: 'info',
                message: line.trim(),
                file,
                line: index + 1,
              });
            }
          });
        }

        return {
          analyzer: 'my-analyzer',
          findings,
          stats: { filesAnalyzed: context.files.length },
          duration: 0,
        };
      },
    },
  ],

  // Custom reporters
  reporters: [
    {
      name: 'my-reporter',
      format: 'custom',

      async generate(results, config) {
        console.log('Custom Report');
        console.log('=============');
        console.log(\`Total findings: \${results.totalFindings}\`);
        for (const result of results.results) {
          console.log(\`\\n\${result.analyzer}: \${result.findings.length} issues\`);
        }
      },
    },
  ],
};
`;
}
