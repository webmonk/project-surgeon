import type { Severity } from './config.js';

/**
 * Types of findings that analyzers can produce
 */
export type FindingType =
  | 'dead-file'
  | 'unused-export'
  | 'circular-dependency'
  | 'large-file'
  | 'large-function'
  | 'missing-env-var'
  | 'unused-env-var'
  | 'high-cyclomatic-complexity'
  | 'high-cognitive-complexity'
  | 'naming-convention'
  | 'import-order'
  | 'import-group-gap'
  | 'import-alphabetical'
  | 'duplicate-import'
  | 'import-line-length'
  | 'unused-import'
  | `security-${string}`
  | `a11y-${string}`;

/**
 * A single issue found during analysis
 */
export interface Finding {
  /** Unique identifier for this finding type */
  id: string;

  /** Category of the finding */
  type: FindingType;

  /** Severity level */
  severity: Severity;

  /** Human-readable message describing the issue */
  message: string;

  /** File path where the issue was found */
  file: string;

  /** Line number (1-indexed) if applicable */
  line?: number;

  /** Column number (1-indexed) if applicable */
  column?: number;

  /** Additional structured data about the finding */
  metadata?: FindingMetadata;
}

/**
 * Additional context for specific finding types
 */
export interface FindingMetadata {
  /** For unused exports: the export name */
  exportName?: string;

  /** For circular deps: the full cycle path */
  cyclePath?: string[];

  /** For size issues: actual count */
  actualLines?: number;

  /** For size issues: threshold exceeded */
  threshold?: number;

  /** For env issues: variable name */
  variableName?: string;

  /** For env issues: locations where the variable is used */
  usageLocations?: FileLocation[];

  /** For complexity issues: the function name */
  functionName?: string;

  /** For complexity issues: the calculated complexity value */
  complexity?: number;

  /** For complexity issues: the type of complexity measured */
  complexityType?: 'cyclomatic' | 'cognitive';

  /** For naming issues: the identifier being checked */
  identifier?: string;

  /** For naming issues: the expected naming convention */
  expected?: string;

  /** For naming issues: the type of identifier */
  identifierType?: string;

  /** For import issues: the module specifier */
  module?: string;

  /** For import issues: import group classification */
  group?: string;

  /** For security issues: the pattern that matched */
  pattern?: string;

  /** For security issues: the matched text */
  match?: string;

  /** For a11y issues: the rule name */
  rule?: string;

  /** For a11y issues: suggested fix */
  fix?: string;

  /** For import issues: the name of an import */
  importName?: string;
}

export interface FileLocation {
  file: string;
  line: number;
  column?: number;
}
