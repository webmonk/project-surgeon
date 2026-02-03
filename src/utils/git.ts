import { execSync, exec } from 'node:child_process';
import { resolve } from 'node:path';
import { promisify } from 'node:util';

const execAsync = promisify(exec);

export interface GitInfo {
  isRepo: boolean;
  branch?: string;
  root?: string;
  isDirty?: boolean;
}

export interface ChangedFile {
  path: string;
  status: 'added' | 'modified' | 'deleted' | 'renamed';
}

/**
 * Check if the current directory is a git repository
 */
export function isGitRepo(cwd: string): boolean {
  try {
    execSync('git rev-parse --is-inside-work-tree', {
      cwd,
      stdio: 'pipe',
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Get git repository information
 */
export async function getGitInfo(cwd: string): Promise<GitInfo> {
  if (!isGitRepo(cwd)) {
    return { isRepo: false };
  }

  try {
    const [branchResult, rootResult, statusResult] = await Promise.all([
      execAsync('git rev-parse --abbrev-ref HEAD', { cwd }),
      execAsync('git rev-parse --show-toplevel', { cwd }),
      execAsync('git status --porcelain', { cwd }),
    ]);

    return {
      isRepo: true,
      branch: branchResult.stdout.trim(),
      root: rootResult.stdout.trim(),
      isDirty: statusResult.stdout.trim().length > 0,
    };
  } catch {
    return { isRepo: false };
  }
}

/**
 * Get files changed since a base reference (branch, commit, or tag)
 */
export async function getChangedFilesSince(
  cwd: string,
  base: string
): Promise<ChangedFile[]> {
  if (!isGitRepo(cwd)) {
    throw new Error('Not a git repository');
  }

  try {
    // Get the merge base between current HEAD and the base reference
    const { stdout: mergeBase } = await execAsync(
      `git merge-base HEAD ${base}`,
      { cwd }
    );

    // Get diff between merge base and current HEAD
    const { stdout: diffOutput } = await execAsync(
      `git diff --name-status ${mergeBase.trim()}...HEAD`,
      { cwd }
    );

    return parseDiffOutput(diffOutput, cwd);
  } catch {
    // Fallback: try direct diff (for cases like comparing to a specific commit)
    try {
      const { stdout: diffOutput } = await execAsync(
        `git diff --name-status ${base}...HEAD`,
        { cwd }
      );
      return parseDiffOutput(diffOutput, cwd);
    } catch {
      throw new Error(`Cannot find reference: ${base}`);
    }
  }
}

/**
 * Get uncommitted changes (staged and unstaged)
 */
export async function getUncommittedChanges(cwd: string): Promise<ChangedFile[]> {
  if (!isGitRepo(cwd)) {
    throw new Error('Not a git repository');
  }

  const { stdout } = await execAsync('git status --porcelain', { cwd });
  const files: ChangedFile[] = [];

  for (const line of stdout.trim().split('\n')) {
    if (!line) continue;

    const status = line.substring(0, 2).trim();
    const filePath = line.substring(3);

    // Skip renamed files' old names (indicated by ->)
    if (filePath.includes(' -> ')) {
      const newPath = filePath.split(' -> ')[1] ?? filePath;
      files.push({
        path: resolve(cwd, newPath),
        status: 'renamed',
      });
      continue;
    }

    files.push({
      path: resolve(cwd, filePath),
      status: mapGitStatus(status),
    });
  }

  return files;
}

/**
 * Get files changed in the last N commits
 */
export async function getChangedInLastCommits(
  cwd: string,
  count: number
): Promise<ChangedFile[]> {
  if (!isGitRepo(cwd)) {
    throw new Error('Not a git repository');
  }

  const { stdout } = await execAsync(
    `git diff --name-status HEAD~${count}...HEAD`,
    { cwd }
  );

  return parseDiffOutput(stdout, cwd);
}

/**
 * Get the default branch name (main or master)
 */
export async function getDefaultBranch(cwd: string): Promise<string> {
  if (!isGitRepo(cwd)) {
    throw new Error('Not a git repository');
  }

  // Try to get from remote origin
  try {
    const { stdout } = await execAsync(
      'git symbolic-ref refs/remotes/origin/HEAD',
      { cwd }
    );
    const ref = stdout.trim();
    return ref.replace('refs/remotes/origin/', '');
  } catch {
    // Fallback: check if main or master exists
    try {
      await execAsync('git rev-parse --verify main', { cwd });
      return 'main';
    } catch {
      try {
        await execAsync('git rev-parse --verify master', { cwd });
        return 'master';
      } catch {
        return 'main'; // Default assumption
      }
    }
  }
}

function parseDiffOutput(output: string, cwd: string): ChangedFile[] {
  const files: ChangedFile[] = [];

  for (const line of output.trim().split('\n')) {
    if (!line) continue;

    const parts = line.split('\t');
    const status = parts[0] ?? '';
    const filePath = parts[parts.length - 1] ?? ''; // Handle renames (R100\told\tnew)

    if (!filePath) continue;

    files.push({
      path: resolve(cwd, filePath),
      status: mapGitStatus(status),
    });
  }

  return files;
}

function mapGitStatus(status: string): ChangedFile['status'] {
  if (status.startsWith('A') || status === '??') return 'added';
  if (status.startsWith('M') || status === 'MM' || status === ' M') return 'modified';
  if (status.startsWith('D')) return 'deleted';
  if (status.startsWith('R')) return 'renamed';
  return 'modified'; // Default
}
