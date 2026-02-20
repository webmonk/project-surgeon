import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type {
  Analyzer,
  AnalysisContext,
  AnalyzerResult,
  Finding,
  FileLocation,
} from '../types/index.js';
import { getRelativePath } from '../core/file-discovery.js';

interface EnvVariable {
  name: string;
  file: string;
  line: number;
}

interface EnvUsage {
  name: string;
  locations: FileLocation[];
}

/**
 * Analyzer that audits environment variable usage
 */
export const envAnalyzer: Analyzer = {
  name: 'env',
  description: 'Audit environment variable usage',

  async analyze(context: AnalysisContext): Promise<AnalyzerResult> {
    const startTime = Date.now();
    const findings: Finding[] = [];
    const { config, files, rootDir } = context;

    const envFiles = config.analyzers.env.files ?? ['.env'];

    // Parse .env files
    const definedVars = new Map<string, EnvVariable>();
    for (const envFile of envFiles) {
      const envPath = join(rootDir, envFile);
      if (existsSync(envPath)) {
        const vars = await parseEnvFile(envPath, envFile);
        for (const v of vars) {
          definedVars.set(v.name, v);
        }
      }
    }

    // Scan code for process.env usage
    const usedVars = new Map<string, EnvUsage>();
    for (const file of files) {
      const usages = await scanFileForEnvUsage(file, rootDir);
      for (const usage of usages) {
        if (!usedVars.has(usage.name)) {
          usedVars.set(usage.name, { name: usage.name, locations: [] });
        }
        usedVars.get(usage.name)!.locations.push(...usage.locations);
      }
    }

    // Find missing variables (used but not defined)
    let missingId = 0;
    for (const [name, usage] of usedVars) {
      // Skip common built-in env vars
      if (isBuiltInEnvVar(name)) continue;

      if (!definedVars.has(name)) {
        missingId++;
        findings.push({
          id: `env-missing-${missingId}`,
          type: 'missing-env-var',
          severity: 'warning',
          message: `Environment variable "${name}" is used but not defined in ${envFiles.join(', ')}`,
          file: usage.locations[0]?.file ?? 'unknown',
          line: usage.locations[0]?.line,
          metadata: {
            variableName: name,
            usageLocations: usage.locations,
          },
        });
      }
    }

    // Find unused variables (defined but not used)
    let unusedId = 0;
    for (const [name, def] of definedVars) {
      if (!usedVars.has(name)) {
        unusedId++;
        findings.push({
          id: `env-unused-${unusedId}`,
          type: 'unused-env-var',
          severity: 'info',
          message: `Environment variable "${name}" is defined but not used in code`,
          file: def.file,
          line: def.line,
          metadata: {
            variableName: name,
          },
        });
      }
    }

    return {
      analyzer: this.name,
      findings,
      stats: {
        filesAnalyzed: files.length,
        definedVariables: definedVars.size,
        usedVariables: usedVars.size,
        missingVariables: findings.filter((f) => f.type === 'missing-env-var').length,
        unusedVariables: findings.filter((f) => f.type === 'unused-env-var').length,
      },
      duration: Date.now() - startTime,
    };
  },
};

async function parseEnvFile(filePath: string, relativePath: string): Promise<EnvVariable[]> {
  const content = await readFile(filePath, 'utf-8');
  const variables: EnvVariable[] = [];
  const lines = content.split('\n');

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]?.trim() ?? '';

    // Skip empty lines and comments
    if (!line || line.startsWith('#')) continue;

    // Parse KEY=value format
    const match = line.match(/^([A-Z_][A-Z0-9_]*)\s*=/i);
    if (match?.[1]) {
      variables.push({
        name: match[1],
        file: relativePath,
        line: i + 1,
      });
    }
  }

  return variables;
}

async function scanFileForEnvUsage(filePath: string, rootDir: string): Promise<EnvUsage[]> {
  const content = await readFile(filePath, 'utf-8');
  const usages = new Map<string, FileLocation[]>();
  const lines = content.split('\n');
  const relativePath = getRelativePath(filePath, rootDir);

  // Patterns to match process.env.VAR_NAME or process.env['VAR_NAME']
  const dotAccessPattern = /process\.env\.([A-Z][A-Z0-9_]*)/g;
  const bracketAccessPattern = /process\.env\[['"]([A-Z][A-Z0-9_]*)['"]\]/g;
  const destructurePattern = /const\s*\{([^}]+)\}\s*=\s*process\.env/g;

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const line = lines[lineIndex] ?? '';

    // Skip comment lines
    const trimmedLine = line.trim();
    if (
      trimmedLine.startsWith('//') ||
      trimmedLine.startsWith('*') ||
      trimmedLine.startsWith('/*')
    ) {
      continue;
    }

    // Match dot access: process.env.DATABASE_URL
    for (const match of line.matchAll(dotAccessPattern)) {
      const name = match[1];
      if (name && isValidEnvVarName(name)) {
        addUsage(usages, name, relativePath, lineIndex + 1);
      }
    }

    // Match bracket access: process.env['DATABASE_URL']
    for (const match of line.matchAll(bracketAccessPattern)) {
      const name = match[1];
      if (name && isValidEnvVarName(name)) {
        addUsage(usages, name, relativePath, lineIndex + 1);
      }
    }

    // Match destructuring: const { DATABASE_URL } = process.env
    for (const match of line.matchAll(destructurePattern)) {
      const destructured = match[1];
      if (destructured) {
        const varNames = destructured.split(',').map((s) => s.trim().split(':')[0]?.trim() ?? '');
        for (const name of varNames) {
          if (name && isValidEnvVarName(name)) {
            addUsage(usages, name, relativePath, lineIndex + 1);
          }
        }
      }
    }
  }

  return Array.from(usages.entries()).map(([name, locations]) => ({
    name,
    locations,
  }));
}

function addUsage(
  usages: Map<string, FileLocation[]>,
  name: string,
  file: string,
  line: number
): void {
  if (!usages.has(name)) {
    usages.set(name, []);
  }
  usages.get(name)!.push({ file, line });
}

function isValidEnvVarName(name: string): boolean {
  // Filter out placeholder names commonly used in examples/docs
  const placeholders = new Set([
    'VAR_NAME',
    'VARIABLE_NAME',
    'ENV_VAR',
    'YOUR_VAR',
    'EXAMPLE',
    'PLACEHOLDER',
  ]);

  if (placeholders.has(name)) {
    return false;
  }

  // Must start with uppercase letter and be at least 2 chars
  if (name.length < 2) {
    return false;
  }

  return true;
}

function isBuiltInEnvVar(name: string): boolean {
  const builtIns = new Set([
    'NODE_ENV',
    'PATH',
    'HOME',
    'USER',
    'PWD',
    'SHELL',
    'TERM',
    'LANG',
    'TZ',
    'CI',
    'DEBUG',
  ]);
  return builtIns.has(name);
}
