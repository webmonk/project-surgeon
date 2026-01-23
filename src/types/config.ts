/**
 * Configuration for the surgeon CLI
 */
export interface SurgeonConfig {
  /** Root directory to analyze (defaults to cwd) */
  rootDir: string;

  /** Glob patterns for files to include */
  include: string[];

  /** Glob patterns for files to exclude */
  exclude: string[];

  /** Maximum lines per file before warning */
  maxFileLines: number;

  /** Maximum lines per function before warning */
  maxFunctionLines: number;

  /** Analyzer-specific configuration */
  analyzers: AnalyzerConfigs;

  /** Output directory for reports */
  outputDir: string;

  /** Enabled reporters */
  reporters: ReporterType[];

  /** Plugin names or paths to load */
  plugins?: string[];
}

export interface AnalyzerConfigs {
  deadcode: DeadcodeConfig;
  deps: DepsConfig;
  env: EnvConfig;
  size: SizeConfig;
  complexity: ComplexityConfig;
  naming: NamingConfig;
  security: SecurityConfig;
  imports: ImportsConfig;
  a11y: A11yConfig;
}

export interface DeadcodeConfig {
  enabled: boolean;
  /** Additional entry points that should not be considered dead */
  entryPoints?: string[];
}

export interface DepsConfig {
  enabled: boolean;
  /** Maximum allowed dependency depth */
  maxDepth?: number;
}

export interface EnvConfig {
  enabled: boolean;
  /** Env files to check (defaults to ['.env']) */
  files: string[];
}

export interface SizeConfig {
  enabled: boolean;
  /** Override max file lines for this analyzer */
  maxFileLines?: number;
  /** Override max function lines for this analyzer */
  maxFunctionLines?: number;
}

export interface ComplexityConfig {
  enabled: boolean;
  /** Maximum cyclomatic complexity before warning (default: 10) */
  maxCyclomaticComplexity?: number;
  /** Maximum cognitive complexity before warning (default: 15) */
  maxCognitiveComplexity?: number;
}

export interface NamingConfig {
  enabled: boolean;
  /** Naming conventions for different identifiers */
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

export interface SecurityConfig {
  enabled: boolean;
  /** Additional patterns to check */
  customPatterns?: Array<{
    name: string;
    pattern: string;
    message: string;
    severity: 'error' | 'warning';
  }>;
}

export interface ImportsConfig {
  enabled: boolean;
  /** Import group order */
  sortOrder?: ('builtin' | 'external' | 'internal' | 'parent' | 'sibling' | 'index')[];
  /** Require blank line between groups */
  groupGap?: boolean;
  /** Max import line length */
  maxLineLength?: number;
}

export interface A11yConfig {
  enabled: boolean;
  /** Rules to disable */
  disabledRules?: string[];
}

export type ReporterType = 'terminal' | 'markdown' | 'json' | 'html';

/**
 * Partial config for user-provided configuration
 */
export type UserConfig = Partial<
  Omit<SurgeonConfig, 'analyzers'> & {
    analyzers?: Partial<{
      [K in keyof AnalyzerConfigs]?: Partial<AnalyzerConfigs[K]>;
    }>;
  }
>;

/**
 * CLI options that can override config
 */
export interface CliOptions {
  cwd?: string;
  config?: string;
  json?: boolean;
  quiet?: boolean;
  verbose?: boolean;
  failOn?: Severity;
}

export type Severity = 'error' | 'warning' | 'info';
