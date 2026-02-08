import { Project } from 'ts-morph';
import type { Analyzer, AnalysisContext, AnalyzerResult, Finding } from '../types/index.js';
import { getIgnoreDirectives, isFileIgnored, isLineIgnored } from '../utils/ignore.js';

interface ImportsConfig {
  enabled: boolean;
  sortOrder?: ('builtin' | 'external' | 'internal' | 'parent' | 'sibling' | 'index')[];
  groupGap?: boolean;
  maxLineLength?: number;
}

const DEFAULT_SORT_ORDER = ['builtin', 'external', 'internal', 'parent', 'sibling', 'index'] as const;

const BUILTIN_MODULES = new Set([
  'assert', 'buffer', 'child_process', 'cluster', 'console', 'constants',
  'crypto', 'dgram', 'dns', 'domain', 'events', 'fs', 'http', 'https',
  'module', 'net', 'os', 'path', 'perf_hooks', 'process', 'punycode',
  'querystring', 'readline', 'repl', 'stream', 'string_decoder', 'sys',
  'timers', 'tls', 'tty', 'url', 'util', 'v8', 'vm', 'worker_threads', 'zlib',
  // Node: prefixed versions
  'node:assert', 'node:buffer', 'node:child_process', 'node:cluster',
  'node:console', 'node:constants', 'node:crypto', 'node:dgram', 'node:dns',
  'node:domain', 'node:events', 'node:fs', 'node:http', 'node:https',
  'node:module', 'node:net', 'node:os', 'node:path', 'node:perf_hooks',
  'node:process', 'node:punycode', 'node:querystring', 'node:readline',
  'node:repl', 'node:stream', 'node:string_decoder', 'node:sys', 'node:timers',
  'node:tls', 'node:tty', 'node:url', 'node:util', 'node:v8', 'node:vm',
  'node:worker_threads', 'node:zlib',
]);

type ImportGroup = 'builtin' | 'external' | 'internal' | 'parent' | 'sibling' | 'index';

/**
 * Analyzer that checks import organization
 */
export const importsAnalyzer: Analyzer = {
  name: 'imports',
  description: 'Check import organization and ordering',

  async analyze(context: AnalysisContext): Promise<AnalyzerResult> {
    const startTime = Date.now();
    const findings: Finding[] = [];
    const config: ImportsConfig = {
      sortOrder: [...DEFAULT_SORT_ORDER],
      groupGap: true,
      maxLineLength: 100,
      ...context.config.analyzers.imports,
      enabled: context.config.analyzers.imports?.enabled ?? true,
    };

    const project = new Project({
      compilerOptions: {
        allowJs: true,
        checkJs: false,
        noEmit: true,
        skipLibCheck: true,
      },
    });

    for (const filePath of context.files) {
      project.addSourceFileAtPath(filePath);
    }

    for (const sourceFile of project.getSourceFiles()) {
      const filePath = sourceFile.getFilePath();

      // Check file-level ignore
      const ignoreDirectives = await getIgnoreDirectives(filePath);
      if (isFileIgnored(ignoreDirectives, 'imports')) {
        continue;
      }

      const importDeclarations = sourceFile.getImportDeclarations();
      if (importDeclarations.length < 2) continue;

      // Analyze import groups
      const imports = importDeclarations.map((decl) => {
        const moduleSpecifier = decl.getModuleSpecifierValue();
        return {
          declaration: decl,
          module: moduleSpecifier,
          line: decl.getStartLineNumber(),
          group: classifyImport(moduleSpecifier),
        };
      });

      // Check ordering within groups and between groups
      let lastGroup: ImportGroup | null = null;
      let lastLine = 0;
      let lastModuleInGroup = '';

      for (let i = 0; i < imports.length; i++) {
        const imp = imports[i];
        if (!imp) continue;

        const line = imp.line;

        if (isLineIgnored(ignoreDirectives, line, 'imports')) continue;

        // Check group ordering
        if (lastGroup !== null && imp.group !== lastGroup) {
          const lastGroupIndex = config.sortOrder!.indexOf(lastGroup);
          const currentGroupIndex = config.sortOrder!.indexOf(imp.group);

          if (currentGroupIndex < lastGroupIndex) {
            findings.push({
              id: `imports-order-${findings.length + 1}`,
              type: 'import-order',
              message: `Import from "${imp.module}" (${imp.group}) should come before ${lastGroup} imports`,
              file: filePath,
              line,
              severity: 'warning',
              metadata: {
                module: imp.module,
                group: imp.group,
                expected: lastGroup,
              },
            });
          }

          // Check for gap between groups
          if (config.groupGap && line - lastLine === 1) {
            findings.push({
              id: `imports-gap-${findings.length + 1}`,
              type: 'import-group-gap',
              message: `Missing blank line between ${lastGroup} and ${imp.group} import groups`,
              file: filePath,
              line,
              severity: 'warning',
              metadata: {
                group: imp.group,
              },
            });
          }

          lastModuleInGroup = '';
        }

        // Check alphabetical ordering within groups
        if (imp.group === lastGroup && lastModuleInGroup) {
          if (imp.module.localeCompare(lastModuleInGroup) < 0) {
            findings.push({
              id: `imports-alpha-${findings.length + 1}`,
              type: 'import-alphabetical',
              message: `Import "${imp.module}" should come before "${lastModuleInGroup}" (alphabetical order)`,
              file: filePath,
              line,
              severity: 'warning',
              metadata: {
                module: imp.module,
                expected: lastModuleInGroup,
              },
            });
          }
        }

        // Check for duplicate imports
        for (let j = 0; j < i; j++) {
          const prevImp = imports[j];
          if (prevImp && prevImp.module === imp.module) {
            findings.push({
              id: `imports-dup-${findings.length + 1}`,
              type: 'duplicate-import',
              message: `Duplicate import from "${imp.module}"`,
              file: filePath,
              line,
              severity: 'warning',
              metadata: {
                module: imp.module,
              },
            });
            break;
          }
        }

        // Check import line length
        const importText = imp.declaration.getText();
        if (importText.length > (config.maxLineLength ?? 100) && !importText.includes('\n')) {
          findings.push({
            id: `imports-length-${findings.length + 1}`,
            type: 'import-line-length',
            message: `Import statement exceeds ${config.maxLineLength} characters, consider splitting`,
            file: filePath,
            line,
            severity: 'warning',
            metadata: {
              module: imp.module,
              actualLines: importText.length,
              threshold: config.maxLineLength ?? 100,
            },
          });
        }

        // Check for unused named imports (basic check)
        const namedImports = imp.declaration.getNamedImports();
        for (const named of namedImports) {
          const importName = named.getName();
          const alias = named.getAliasNode()?.getText() ?? importName;

          // Simple check: search for usage in file (excluding the import itself)
          const fullText = sourceFile.getFullText();
          const importEnd = imp.declaration.getEnd();
          const restOfFile = fullText.substring(importEnd);

          // Very basic: check if identifier appears elsewhere
          const usageRegex = new RegExp(`\\b${alias}\\b`);
          if (!usageRegex.test(restOfFile)) {
            findings.push({
              id: `imports-unused-${findings.length + 1}`,
              type: 'unused-import',
              message: `Import "${importName}" appears to be unused`,
              file: filePath,
              line,
              severity: 'warning',
              metadata: {
                importName,
                module: imp.module,
              },
            });
          }
        }

        lastGroup = imp.group;
        lastLine = line;
        lastModuleInGroup = imp.module;
      }
    }

    return {
      analyzer: 'imports',
      findings,
      stats: {
        filesAnalyzed: context.files.length,
      },
      duration: Date.now() - startTime,
    };
  },
};

function classifyImport(moduleSpecifier: string): ImportGroup {
  // Builtin Node.js modules
  if (BUILTIN_MODULES.has(moduleSpecifier) || moduleSpecifier.startsWith('node:')) {
    return 'builtin';
  }

  // Relative imports
  if (moduleSpecifier.startsWith('.')) {
    if (moduleSpecifier === '.' || moduleSpecifier === './index' || moduleSpecifier.match(/^\.\/index\./)) {
      return 'index';
    }
    if (moduleSpecifier.startsWith('..')) {
      return 'parent';
    }
    return 'sibling';
  }

  // Internal (workspace) packages often start with @org/
  if (moduleSpecifier.startsWith('@') && !moduleSpecifier.startsWith('@types/')) {
    // Could be internal or external, default to external
    // Projects can configure internal patterns
    return 'external';
  }

  // External packages (from node_modules)
  return 'external';
}
