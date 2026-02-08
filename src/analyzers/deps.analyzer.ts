import type { Analyzer, AnalysisContext, AnalyzerResult, Finding } from '../types/index.js';
import { getRelativePath } from '../core/file-discovery.js';
import { createProject, addFilesToProject, extractImports } from '../utils/ast.js';
import { getIgnoreDirectives, isFileIgnored } from '../utils/ignore.js';

interface DependencyGraph {
  /** Map of file path to its dependencies */
  dependencies: Map<string, Set<string>>;
  /** Map of file path to files that depend on it */
  dependents: Map<string, Set<string>>;
}

interface Cycle {
  path: string[];
}

/**
 * Analyzer that builds a dependency graph and detects circular dependencies
 */
export const depsAnalyzer: Analyzer = {
  name: 'deps',
  description: 'Analyze dependencies and detect circular imports',

  async analyze(context: AnalysisContext): Promise<AnalyzerResult> {
    const startTime = Date.now();
    const findings: Finding[] = [];
    const { files, rootDir } = context;

    // Build the project
    const project = createProject(rootDir);
    addFilesToProject(project, files);

    // Build dependency graph
    const graph = buildDependencyGraph(project, rootDir);

    // Detect cycles
    const cycles = detectCycles(graph);

    // Get ignored files
    const ignoredFiles = new Set<string>();
    for (const file of files) {
      const directives = await getIgnoreDirectives(file);
      if (isFileIgnored(directives, 'deps')) {
        ignoredFiles.add(file);
      }
    }

    // Convert cycles to findings, filtering out cycles with ignored files
    let cycleId = 0;
    for (const cycle of cycles) {
      // Skip cycles that include any ignored file
      if (cycle.path.some((p) => ignoredFiles.has(p))) {
        continue;
      }

      cycleId++;
      const relativePath = cycle.path.map((p) => getRelativePath(p, rootDir));

      findings.push({
        id: `deps-cycle-${cycleId}`,
        type: 'circular-dependency',
        severity: 'error',
        message: `Circular dependency detected: ${relativePath.join(' → ')}`,
        file: getRelativePath(cycle.path[0] ?? '', rootDir),
        metadata: {
          cyclePath: relativePath,
        },
      });
    }

    // Calculate stats
    let totalImports = 0;
    let maxDepth = 0;
    let mostImported = '';
    let mostImportedCount = 0;
    let mostDependencies = '';
    let mostDependenciesCount = 0;

    for (const [file, deps] of graph.dependencies) {
      totalImports += deps.size;
      if (deps.size > mostDependenciesCount) {
        mostDependenciesCount = deps.size;
        mostDependencies = getRelativePath(file, rootDir);
      }
    }

    for (const [file, dependents] of graph.dependents) {
      if (dependents.size > mostImportedCount) {
        mostImportedCount = dependents.size;
        mostImported = getRelativePath(file, rootDir);
      }
    }

    // Calculate max depth (simplified BFS)
    maxDepth = calculateMaxDepth(graph);

    return {
      analyzer: this.name,
      findings,
      stats: {
        filesAnalyzed: files.length,
        totalImports,
        circularDependencies: cycles.length,
        maxDepth,
        mostImported: mostImported || 'N/A',
        mostImportedCount,
        mostDependencies: mostDependencies || 'N/A',
        mostDependenciesCount,
      },
      duration: Date.now() - startTime,
    };
  },
};

function buildDependencyGraph(
  project: ReturnType<typeof createProject>,
  rootDir: string
): DependencyGraph {
  const dependencies = new Map<string, Set<string>>();
  const dependents = new Map<string, Set<string>>();

  for (const sourceFile of project.getSourceFiles()) {
    const filePath = sourceFile.getFilePath();
    const imports = extractImports(sourceFile, rootDir);

    if (!dependencies.has(filePath)) {
      dependencies.set(filePath, new Set());
    }

    for (const imp of imports) {
      // Skip external modules and type-only imports
      if (!imp.resolvedPath || imp.isTypeOnly) {
        continue;
      }

      dependencies.get(filePath)!.add(imp.resolvedPath);

      if (!dependents.has(imp.resolvedPath)) {
        dependents.set(imp.resolvedPath, new Set());
      }
      dependents.get(imp.resolvedPath)!.add(filePath);
    }
  }

  return { dependencies, dependents };
}

function detectCycles(graph: DependencyGraph): Cycle[] {
  const cycles: Cycle[] = [];
  const visited = new Set<string>();
  const recursionStack = new Set<string>();
  const seenCycles = new Set<string>();

  function dfs(node: string, path: string[]): void {
    visited.add(node);
    recursionStack.add(node);

    const deps = graph.dependencies.get(node) ?? new Set();

    for (const dep of deps) {
      if (!visited.has(dep)) {
        dfs(dep, [...path, dep]);
      } else if (recursionStack.has(dep)) {
        // Found a cycle
        const cycleStart = path.indexOf(dep);
        if (cycleStart !== -1) {
          const cyclePath = [...path.slice(cycleStart), dep];
          const cycleKey = [...cyclePath].sort().join('|');

          // Only add if we haven't seen this cycle
          if (!seenCycles.has(cycleKey)) {
            seenCycles.add(cycleKey);
            cycles.push({ path: cyclePath });
          }
        }
      }
    }

    recursionStack.delete(node);
  }

  for (const node of graph.dependencies.keys()) {
    if (!visited.has(node)) {
      dfs(node, [node]);
    }
  }

  return cycles;
}

function calculateMaxDepth(graph: DependencyGraph): number {
  const depths = new Map<string, number>();

  function getDepth(node: string, visited: Set<string>): number {
    if (visited.has(node)) {
      return 0; // Cycle, don't count further
    }

    if (depths.has(node)) {
      return depths.get(node)!;
    }

    visited.add(node);
    const deps = graph.dependencies.get(node) ?? new Set();

    let maxChildDepth = 0;
    for (const dep of deps) {
      maxChildDepth = Math.max(maxChildDepth, getDepth(dep, new Set(visited)));
    }

    const depth = maxChildDepth + 1;
    depths.set(node, depth);
    return depth;
  }

  let maxDepth = 0;
  for (const node of graph.dependencies.keys()) {
    maxDepth = Math.max(maxDepth, getDepth(node, new Set()));
  }

  return maxDepth;
}
