import { Project, SyntaxKind } from 'ts-morph';
import type { Analyzer, AnalysisContext, AnalyzerResult, Finding } from '../types/index.js';
import { getIgnoreDirectives, isFileIgnored, isLineIgnored } from '../utils/ignore.js';

interface NamingConfig {
  enabled: boolean;
  conventions?: {
    variables?: 'camelCase' | 'snake_case' | 'PascalCase';
    functions?: 'camelCase' | 'snake_case' | 'PascalCase';
    classes?: 'PascalCase';
    interfaces?: 'PascalCase' | 'IPascalCase';
    types?: 'PascalCase';
    constants?: 'UPPER_SNAKE_CASE' | 'camelCase';
    files?: 'kebab-case' | 'camelCase' | 'PascalCase' | 'snake_case';
  };
}

const DEFAULT_CONVENTIONS = {
  variables: 'camelCase' as const,
  functions: 'camelCase' as const,
  classes: 'PascalCase' as const,
  interfaces: 'PascalCase' as const,
  types: 'PascalCase' as const,
  constants: 'UPPER_SNAKE_CASE' as const,
  files: 'kebab-case' as const,
};

/**
 * Analyzer that checks naming conventions
 */
export const namingAnalyzer: Analyzer = {
  name: 'naming',
  description: 'Check naming conventions for variables, functions, classes, etc.',

  async analyze(context: AnalysisContext): Promise<AnalyzerResult> {
    const startTime = Date.now();
    const findings: Finding[] = [];
    const config: NamingConfig = {
      ...context.config.analyzers.naming,
      enabled: context.config.analyzers.naming?.enabled ?? true,
    };
    const conventions = { ...DEFAULT_CONVENTIONS, ...config.conventions };

    const project = new Project({
      compilerOptions: {
        allowJs: true,
        checkJs: false,
        noEmit: true,
        skipLibCheck: true,
      },
    });

    // Add all files to the project
    for (const filePath of context.files) {
      project.addSourceFileAtPath(filePath);
    }

    for (const sourceFile of project.getSourceFiles()) {
      const filePath = sourceFile.getFilePath();

      // Check file-level ignore
      const ignoreDirectives = await getIgnoreDirectives(filePath);
      if (isFileIgnored(ignoreDirectives, 'naming')) {
        continue;
      }

      // Check file naming
      const fileName = sourceFile.getBaseNameWithoutExtension();
      if (!checkNamingConvention(fileName, conventions.files)) {
        findings.push({
          id: `naming-file-${findings.length + 1}`,
          type: 'naming-convention',
          message: `File name "${fileName}" should be ${conventions.files}`,
          file: filePath,
          severity: 'warning',
          metadata: {
            identifier: fileName,
            expected: conventions.files,
            identifierType: 'file',
          },
        });
      }

      // Check variable declarations
      for (const varDecl of sourceFile.getDescendantsOfKind(SyntaxKind.VariableDeclaration)) {
        const name = varDecl.getName();
        const line = varDecl.getStartLineNumber();

        if (isLineIgnored(ignoreDirectives, line, 'naming')) continue;

        // Check if it's a constant (const with UPPER_CASE or in module scope)
        const varStatement = varDecl.getParent()?.getParent();
        const isConst = varStatement?.getKind() === SyntaxKind.VariableStatement &&
          varDecl.getParent()?.getKind() === SyntaxKind.VariableDeclarationList;

        // Heuristic: if it's all uppercase, treat as constant
        const isConstant = isConst && /^[A-Z][A-Z0-9_]*$/.test(name);

        if (isConstant) {
          if (!checkNamingConvention(name, conventions.constants)) {
            findings.push({
              id: `naming-const-${findings.length + 1}`,
              type: 'naming-convention',
              message: `Constant "${name}" should be ${conventions.constants}`,
              file: filePath,
              line,
              severity: 'warning',
              metadata: {
                identifier: name,
                expected: conventions.constants,
                identifierType: 'constant',
              },
            });
          }
        } else {
          if (!checkNamingConvention(name, conventions.variables)) {
            // Skip if it starts with underscore (private convention)
            if (name.startsWith('_')) continue;

            findings.push({
              id: `naming-var-${findings.length + 1}`,
              type: 'naming-convention',
              message: `Variable "${name}" should be ${conventions.variables}`,
              file: filePath,
              line,
              severity: 'warning',
              metadata: {
                identifier: name,
                expected: conventions.variables,
                identifierType: 'variable',
              },
            });
          }
        }
      }

      // Check function declarations
      for (const func of sourceFile.getFunctions()) {
        const name = func.getName();
        if (!name) continue;

        const line = func.getStartLineNumber();
        if (isLineIgnored(ignoreDirectives, line, 'naming')) continue;

        if (!checkNamingConvention(name, conventions.functions)) {
          findings.push({
            id: `naming-func-${findings.length + 1}`,
            type: 'naming-convention',
            message: `Function "${name}" should be ${conventions.functions}`,
            file: filePath,
            line,
            severity: 'warning',
            metadata: {
              identifier: name,
              expected: conventions.functions,
              identifierType: 'function',
            },
          });
        }
      }

      // Check class declarations
      for (const cls of sourceFile.getClasses()) {
        const name = cls.getName();
        if (!name) continue;

        const line = cls.getStartLineNumber();
        if (isLineIgnored(ignoreDirectives, line, 'naming')) continue;

        if (!checkNamingConvention(name, conventions.classes)) {
          findings.push({
            id: `naming-class-${findings.length + 1}`,
            type: 'naming-convention',
            message: `Class "${name}" should be ${conventions.classes}`,
            file: filePath,
            line,
            severity: 'warning',
            metadata: {
              identifier: name,
              expected: conventions.classes,
              identifierType: 'class',
            },
          });
        }

        // Check methods
        for (const method of cls.getMethods()) {
          const methodName = method.getName();
          const methodLine = method.getStartLineNumber();

          if (isLineIgnored(ignoreDirectives, methodLine, 'naming')) continue;

          if (!checkNamingConvention(methodName, conventions.functions)) {
            // Skip private methods starting with underscore
            if (methodName.startsWith('_')) continue;

            findings.push({
              id: `naming-method-${findings.length + 1}`,
              type: 'naming-convention',
              message: `Method "${methodName}" should be ${conventions.functions}`,
              file: filePath,
              line: methodLine,
              severity: 'warning',
              metadata: {
                identifier: methodName,
                expected: conventions.functions,
                identifierType: 'method',
              },
            });
          }
        }
      }

      // Check interfaces
      for (const iface of sourceFile.getInterfaces()) {
        const name = iface.getName();
        const line = iface.getStartLineNumber();

        if (isLineIgnored(ignoreDirectives, line, 'naming')) continue;

        if (!checkNamingConvention(name, conventions.interfaces)) {
          findings.push({
            id: `naming-interface-${findings.length + 1}`,
            type: 'naming-convention',
            message: `Interface "${name}" should be ${conventions.interfaces}`,
            file: filePath,
            line,
            severity: 'warning',
            metadata: {
              identifier: name,
              expected: conventions.interfaces,
              identifierType: 'interface',
            },
          });
        }
      }

      // Check type aliases
      for (const typeAlias of sourceFile.getTypeAliases()) {
        const name = typeAlias.getName();
        const line = typeAlias.getStartLineNumber();

        if (isLineIgnored(ignoreDirectives, line, 'naming')) continue;

        if (!checkNamingConvention(name, conventions.types)) {
          findings.push({
            id: `naming-type-${findings.length + 1}`,
            type: 'naming-convention',
            message: `Type "${name}" should be ${conventions.types}`,
            file: filePath,
            line,
            severity: 'warning',
            metadata: {
              identifier: name,
              expected: conventions.types,
              identifierType: 'type',
            },
          });
        }
      }
    }

    return {
      analyzer: 'naming',
      findings,
      stats: {
        filesAnalyzed: context.files.length,
      },
      duration: Date.now() - startTime,
    };
  },
};

function checkNamingConvention(
  name: string,
  convention: string
): boolean {
  switch (convention) {
    case 'camelCase':
      return /^[a-z][a-zA-Z0-9]*$/.test(name);

    case 'PascalCase':
      return /^[A-Z][a-zA-Z0-9]*$/.test(name);

    case 'IPascalCase':
      return /^I[A-Z][a-zA-Z0-9]*$/.test(name);

    case 'snake_case':
      return /^[a-z][a-z0-9_]*$/.test(name);

    case 'UPPER_SNAKE_CASE':
      return /^[A-Z][A-Z0-9_]*$/.test(name);

    case 'kebab-case':
      return /^[a-z][a-z0-9-]*$/.test(name);

    default:
      return true;
  }
}
