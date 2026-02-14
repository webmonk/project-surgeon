import { Project, SyntaxKind, Node } from 'ts-morph';
import type { Analyzer, AnalysisContext, AnalyzerResult, Finding } from '../types/index.js';
import { getIgnoreDirectives, isFileIgnored, isLineIgnored } from '../utils/ignore.js';

interface ComplexityConfig {
  maxCyclomaticComplexity: number;
  maxCognitiveComplexity: number;
}

const DEFAULT_CONFIG: ComplexityConfig = {
  maxCyclomaticComplexity: 10,
  maxCognitiveComplexity: 15,
};

/**
 * Analyzer that detects overly complex functions
 */
export const complexityAnalyzer: Analyzer = {
  name: 'complexity',
  description: 'Detect functions with high cyclomatic or cognitive complexity',

  async analyze(context: AnalysisContext): Promise<AnalyzerResult> {
    const startTime = Date.now();
    const findings: Finding[] = [];
    const config = { ...DEFAULT_CONFIG, ...context.config.analyzers.complexity };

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
      if (isFileIgnored(ignoreDirectives, 'complexity')) {
        continue;
      }

      // Find all functions
      const functions = [
        ...sourceFile.getFunctions(),
        ...sourceFile.getClasses().flatMap((c) => c.getMethods()),
        ...sourceFile.getDescendantsOfKind(SyntaxKind.ArrowFunction),
        ...sourceFile.getDescendantsOfKind(SyntaxKind.FunctionExpression),
      ];

      for (const func of functions) {
        const line = func.getStartLineNumber();

        // Check line-level ignore
        if (isLineIgnored(ignoreDirectives, line, 'complexity')) {
          continue;
        }

        const name = getFunctionName(func);
        const cyclomatic = calculateCyclomaticComplexity(func);
        const cognitive = calculateCognitiveComplexity(func);

        if (cyclomatic > config.maxCyclomaticComplexity) {
          const cyclomaticId = findings.filter((f) => f.type === 'high-cyclomatic-complexity').length + 1;
          findings.push({
            id: `complexity-cyclomatic-${cyclomaticId}`,
            type: 'high-cyclomatic-complexity',
            message: `Function "${name}" has cyclomatic complexity of ${cyclomatic} (max: ${config.maxCyclomaticComplexity})`,
            file: filePath,
            line,
            severity: cyclomatic > config.maxCyclomaticComplexity * 2 ? 'error' : 'warning',
            metadata: {
              functionName: name,
              complexity: cyclomatic,
              threshold: config.maxCyclomaticComplexity,
              complexityType: 'cyclomatic',
            },
          });
        }

        if (cognitive > config.maxCognitiveComplexity) {
          const cognitiveId = findings.filter((f) => f.type === 'high-cognitive-complexity').length + 1;
          findings.push({
            id: `complexity-cognitive-${cognitiveId}`,
            type: 'high-cognitive-complexity',
            message: `Function "${name}" has cognitive complexity of ${cognitive} (max: ${config.maxCognitiveComplexity})`,
            file: filePath,
            line,
            severity: cognitive > config.maxCognitiveComplexity * 2 ? 'error' : 'warning',
            metadata: {
              functionName: name,
              complexity: cognitive,
              threshold: config.maxCognitiveComplexity,
              complexityType: 'cognitive',
            },
          });
        }
      }
    }

    return {
      analyzer: 'complexity',
      findings,
      stats: {
        filesAnalyzed: context.files.length,
      },
      duration: Date.now() - startTime,
    };
  },
};

function getFunctionName(node: Node): string {
  if (Node.isFunctionDeclaration(node) || Node.isMethodDeclaration(node)) {
    return node.getName() ?? '<anonymous>';
  }

  if (Node.isArrowFunction(node) || Node.isFunctionExpression(node)) {
    const parent = node.getParent();
    if (Node.isVariableDeclaration(parent)) {
      return parent.getName();
    }
    if (Node.isPropertyAssignment(parent)) {
      return parent.getName();
    }
    return '<anonymous>';
  }

  return '<unknown>';
}

/**
 * Calculate cyclomatic complexity (McCabe complexity)
 * Counts the number of independent paths through the code
 */
function calculateCyclomaticComplexity(node: Node): number {
  let complexity = 1; // Base complexity

  node.forEachDescendant((descendant) => {
    switch (descendant.getKind()) {
      // Decision points
      case SyntaxKind.IfStatement:
      case SyntaxKind.ConditionalExpression: // ternary
      case SyntaxKind.ForStatement:
      case SyntaxKind.ForInStatement:
      case SyntaxKind.ForOfStatement:
      case SyntaxKind.WhileStatement:
      case SyntaxKind.DoStatement:
      case SyntaxKind.CaseClause:
      case SyntaxKind.CatchClause:
        complexity++;
        break;

      // Logical operators (short-circuit evaluation creates paths)
      case SyntaxKind.BinaryExpression:
        const binaryExpr = descendant;
        const operatorToken = binaryExpr.getChildAtIndex(1);
        if (operatorToken) {
          const operator = operatorToken.getKind();
          if (
            operator === SyntaxKind.AmpersandAmpersandToken ||
            operator === SyntaxKind.BarBarToken ||
            operator === SyntaxKind.QuestionQuestionToken
          ) {
            complexity++;
          }
        }
        break;
    }
  });

  return complexity;
}

/**
 * Calculate cognitive complexity
 * Measures how difficult code is to understand
 */
function calculateCognitiveComplexity(node: Node): number {
  let complexity = 0;
  let nestingLevel = 0;

  function processNode(currentNode: Node): void {
    const kind = currentNode.getKind();

    // Increment for nesting structures
    const isNestingStructure =
      kind === SyntaxKind.IfStatement ||
      kind === SyntaxKind.ForStatement ||
      kind === SyntaxKind.ForInStatement ||
      kind === SyntaxKind.ForOfStatement ||
      kind === SyntaxKind.WhileStatement ||
      kind === SyntaxKind.DoStatement ||
      kind === SyntaxKind.CatchClause ||
      kind === SyntaxKind.ConditionalExpression ||
      kind === SyntaxKind.SwitchStatement;

    if (isNestingStructure) {
      // Add 1 for the structure itself, plus nesting penalty
      complexity += 1 + nestingLevel;
    }

    // Increment for logical operators (no nesting penalty)
    if (kind === SyntaxKind.BinaryExpression) {
      const operatorToken = currentNode.getChildAtIndex(1);
      if (operatorToken) {
        const operator = operatorToken.getKind();
        if (
          operator === SyntaxKind.AmpersandAmpersandToken ||
          operator === SyntaxKind.BarBarToken
        ) {
          complexity++;
        }
      }
    }

    // Increment for break/continue to labels
    if (kind === SyntaxKind.BreakStatement || kind === SyntaxKind.ContinueStatement) {
      const breakContinue = currentNode;
      // Check if it has a label
      if (breakContinue.getChildrenOfKind(SyntaxKind.Identifier).length > 0) {
        complexity++;
      }
    }

    // Recursion detection (function calling itself)
    if (kind === SyntaxKind.CallExpression && Node.isCallExpression(currentNode)) {
      const expression = currentNode.getExpression();
      if (Node.isIdentifier(expression)) {
        const funcName = getFunctionName(node);
        if (expression.getText() === funcName && funcName !== '<anonymous>') {
          complexity++;
        }
      }
    }

    // Process children with nesting tracking
    if (isNestingStructure) {
      nestingLevel++;
      currentNode.forEachChild((child) => processNode(child));
      nestingLevel--;
    } else {
      currentNode.forEachChild((child) => processNode(child));
    }
  }

  // Process all immediate children of the function body
  node.forEachChild((child) => processNode(child));

  return complexity;
}
