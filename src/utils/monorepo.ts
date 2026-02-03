import { existsSync, readFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import fg from 'fast-glob';
import YAML from 'yaml';

export interface WorkspacePackage {
  name: string;
  path: string;
  packageJson: Record<string, unknown>;
}

export interface MonorepoConfig {
  root: string;
  type: 'npm' | 'yarn' | 'pnpm' | 'lerna' | 'nx' | 'turbo' | 'rush' | 'unknown';
  workspacePatterns: string[];
  packages: WorkspacePackage[];
}

/**
 * Detect if the given directory is part of a monorepo
 */
export async function detectMonorepo(dir: string): Promise<MonorepoConfig | null> {
  const root = findMonorepoRoot(dir);
  if (!root) return null;

  const type = detectMonorepoType(root);
  const workspacePatterns = getWorkspacePatterns(root, type);

  if (workspacePatterns.length === 0) return null;

  const packages = await discoverPackages(root, workspacePatterns);

  return {
    root,
    type,
    workspacePatterns,
    packages,
  };
}

/**
 * Find the root of a monorepo by looking for workspace configuration files
 */
function findMonorepoRoot(dir: string): string | null {
  let current = resolve(dir);

  while (current !== dirname(current)) {
    // Check for monorepo indicators
    if (
      existsSync(join(current, 'pnpm-workspace.yaml')) ||
      existsSync(join(current, 'lerna.json')) ||
      existsSync(join(current, 'nx.json')) ||
      existsSync(join(current, 'turbo.json')) ||
      existsSync(join(current, 'rush.json'))
    ) {
      return current;
    }

    // Check package.json for workspaces
    const pkgPath = join(current, 'package.json');
    if (existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8')) as Record<string, unknown>;
        if (pkg.workspaces) {
          return current;
        }
      } catch {
        // Continue searching
      }
    }

    current = dirname(current);
  }

  return null;
}

/**
 * Detect the type of monorepo tool being used
 */
function detectMonorepoType(root: string): MonorepoConfig['type'] {
  if (existsSync(join(root, 'pnpm-workspace.yaml'))) return 'pnpm';
  if (existsSync(join(root, 'lerna.json'))) return 'lerna';
  if (existsSync(join(root, 'nx.json'))) return 'nx';
  if (existsSync(join(root, 'turbo.json'))) return 'turbo';
  if (existsSync(join(root, 'rush.json'))) return 'rush';

  const pkgPath = join(root, 'package.json');
  if (existsSync(pkgPath)) {
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8')) as Record<string, unknown>;
    if (pkg.workspaces) {
      // Check for yarn.lock vs package-lock.json to distinguish
      if (existsSync(join(root, 'yarn.lock'))) return 'yarn';
      return 'npm';
    }
  }

  return 'unknown';
}

/**
 * Get workspace patterns from monorepo configuration
 */
function getWorkspacePatterns(root: string, _type: MonorepoConfig['type']): string[] {
  // PNPM workspace
  const pnpmWorkspacePath = join(root, 'pnpm-workspace.yaml');
  if (existsSync(pnpmWorkspacePath)) {
    try {
      const content = readFileSync(pnpmWorkspacePath, 'utf-8');
      const parsed = YAML.parse(content) as { packages?: string[] };
      return parsed.packages ?? [];
    } catch {
      // Continue
    }
  }

  // Lerna
  const lernaPath = join(root, 'lerna.json');
  if (existsSync(lernaPath)) {
    try {
      const lerna = JSON.parse(readFileSync(lernaPath, 'utf-8')) as { packages?: string[] };
      return lerna.packages ?? ['packages/*'];
    } catch {
      // Continue
    }
  }

  // Nx
  const nxPath = join(root, 'nx.json');
  if (existsSync(nxPath)) {
    // Nx typically uses packages/* and apps/*
    return ['packages/*', 'apps/*', 'libs/*'];
  }

  // Turbo (uses package.json workspaces)
  // Rush (has its own config format)

  // Fallback to package.json workspaces
  const pkgPath = join(root, 'package.json');
  if (existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8')) as {
        workspaces?: string[] | { packages?: string[] };
      };
      if (Array.isArray(pkg.workspaces)) {
        return pkg.workspaces;
      }
      if (pkg.workspaces?.packages) {
        return pkg.workspaces.packages;
      }
    } catch {
      // Continue
    }
  }

  return [];
}

/**
 * Discover all packages in a monorepo
 */
async function discoverPackages(root: string, patterns: string[]): Promise<WorkspacePackage[]> {
  const packages: WorkspacePackage[] = [];

  for (const pattern of patterns) {
    // Convert workspace pattern to glob for package.json
    const pkgPattern = pattern.endsWith('package.json')
      ? pattern
      : join(pattern, 'package.json');

    const matches = await fg(pkgPattern, {
      cwd: root,
      absolute: true,
      ignore: ['**/node_modules/**'],
    });

    for (const pkgPath of matches) {
      try {
        const packageJson = JSON.parse(readFileSync(pkgPath, 'utf-8')) as Record<string, unknown>;
        const name = (packageJson.name as string) ?? dirname(pkgPath).split('/').pop() ?? 'unknown';

        packages.push({
          name,
          path: dirname(pkgPath),
          packageJson,
        });
      } catch {
        // Skip invalid package.json files
      }
    }
  }

  // Sort packages by name
  return packages.sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Get the package that contains a specific file
 */
export function getPackageForFile(
  file: string,
  monorepo: MonorepoConfig
): WorkspacePackage | null {
  const filePath = resolve(file);

  for (const pkg of monorepo.packages) {
    if (filePath.startsWith(pkg.path + '/')) {
      return pkg;
    }
  }

  return null;
}

/**
 * Format a file path relative to its package
 */
export function formatFilePathWithPackage(
  file: string,
  monorepo: MonorepoConfig
): string {
  const pkg = getPackageForFile(file, monorepo);
  if (pkg) {
    const relativePath = file.replace(pkg.path + '/', '');
    return `${pkg.name}:${relativePath}`;
  }
  return file;
}
