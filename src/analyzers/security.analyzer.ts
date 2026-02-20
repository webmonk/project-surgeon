import { readFile } from 'node:fs/promises';
import type { Analyzer, AnalysisContext, AnalyzerResult, Finding } from '../types/index.js';
import { getIgnoreDirectives, isFileIgnored, isLineIgnored } from '../utils/ignore.js';

interface SecurityPattern {
  name: string;
  pattern: RegExp;
  message: string;
  severity: 'error' | 'warning';
}

const SECURITY_PATTERNS: SecurityPattern[] = [
  // Hardcoded secrets
  {
    name: 'hardcoded-password',
    pattern: /(?:password|passwd|pwd)\s*[=:]\s*['"][^'"]{4,}['"]/gi,
    message: 'Possible hardcoded password detected',
    severity: 'error',
  },
  {
    name: 'hardcoded-api-key',
    pattern: /(?:api[_-]?key|apikey)\s*[=:]\s*['"][a-zA-Z0-9_\-]{16,}['"]/gi,
    message: 'Possible hardcoded API key detected',
    severity: 'error',
  },
  {
    name: 'hardcoded-secret',
    pattern: /(?:secret|token|auth)\s*[=:]\s*['"][a-zA-Z0-9_\-]{16,}['"]/gi,
    message: 'Possible hardcoded secret/token detected',
    severity: 'error',
  },
  {
    name: 'aws-access-key',
    pattern: /AKIA[0-9A-Z]{16}/g,
    message: 'AWS Access Key ID detected',
    severity: 'error',
  },
  {
    name: 'private-key',
    pattern: /-----BEGIN\s+(?:RSA\s+)?PRIVATE\s+KEY-----/g,
    message: 'Private key detected in source code',
    severity: 'error',
  },

  // Unsafe patterns
  {
    name: 'eval-usage',
    pattern: /\beval\s*\(/g,
    message: 'Use of eval() is unsafe and can lead to code injection',
    severity: 'error',
  },
  {
    name: 'new-function',
    pattern: /new\s+Function\s*\(/g,
    message: 'Use of new Function() is unsafe and can lead to code injection',
    severity: 'error',
  },
  {
    name: 'innerhtml-assignment',
    pattern: /\.innerHTML\s*=/g,
    message: 'Direct innerHTML assignment can lead to XSS vulnerabilities',
    severity: 'warning',
  },
  {
    name: 'document-write',
    pattern: /document\.write\s*\(/g,
    message: 'document.write() can lead to XSS vulnerabilities',
    severity: 'warning',
  },
  {
    name: 'unsafe-regex',
    pattern: /new\s+RegExp\s*\([^)]*\+/g,
    message: 'Dynamic RegExp with concatenation may be vulnerable to ReDoS',
    severity: 'warning',
  },

  // SQL injection risks
  {
    name: 'sql-concat',
    pattern: /(?:SELECT|INSERT|UPDATE|DELETE|FROM|WHERE).*\+\s*(?:\w+|['"])/gi,
    message: 'SQL query with string concatenation may be vulnerable to SQL injection',
    severity: 'warning',
  },

  // Dangerous Node.js patterns
  {
    name: 'child-process-exec',
    pattern: /(?:exec|execSync)\s*\([^)]*\+/g,
    message: 'Command execution with string concatenation may be vulnerable to command injection',
    severity: 'error',
  },
  {
    name: 'fs-readfile-sync-user-input',
    pattern: /(?:readFileSync|readFile)\s*\([^)]*(?:req\.|params\.|query\.)/g,
    message: 'File read with user input may be vulnerable to path traversal',
    severity: 'error',
  },

  // Crypto issues
  {
    name: 'weak-crypto-md5',
    pattern: /createHash\s*\(\s*['"]md5['"]\s*\)/g,
    message: 'MD5 is cryptographically weak, use SHA-256 or stronger',
    severity: 'warning',
  },
  {
    name: 'weak-crypto-sha1',
    pattern: /createHash\s*\(\s*['"]sha1['"]\s*\)/g,
    message: 'SHA-1 is cryptographically weak, use SHA-256 or stronger',
    severity: 'warning',
  },

  // Sensitive data exposure
  {
    name: 'console-credentials',
    pattern: /console\.log\s*\([^)]*(?:password|secret|token|key|credential)/gi,
    message: 'Logging sensitive data may expose credentials',
    severity: 'warning',
  },

  // Insecure configurations
  {
    name: 'cors-wildcard',
    pattern: /(?:Access-Control-Allow-Origin|cors)['":\s]*['"]\*['"]/gi,
    message: 'CORS wildcard (*) allows any origin, which may be insecure',
    severity: 'warning',
  },
  {
    name: 'http-no-https',
    pattern: /['"]http:\/\/(?!localhost|127\.0\.0\.1)/g,
    message: 'HTTP URLs should use HTTPS for security',
    severity: 'warning',
  },
];

/**
 * Analyzer that detects security vulnerabilities
 */
export const securityAnalyzer: Analyzer = {
  name: 'security',
  description: 'Detect potential security vulnerabilities and unsafe patterns',

  async analyze(context: AnalysisContext): Promise<AnalyzerResult> {
    const startTime = Date.now();
    const findings: Finding[] = [];

    for (const filePath of context.files) {
      // Check file-level ignore
      const ignoreDirectives = await getIgnoreDirectives(filePath);
      if (isFileIgnored(ignoreDirectives, 'security')) {
        continue;
      }

      try {
        const content = await readFile(filePath, 'utf-8');
        const lines = content.split('\n');

        for (const pattern of SECURITY_PATTERNS) {
          // Reset regex state
          pattern.pattern.lastIndex = 0;

          let match;
          while ((match = pattern.pattern.exec(content)) !== null) {
            // Find line number
            const beforeMatch = content.substring(0, match.index);
            const lineNumber = beforeMatch.split('\n').length;

            // Check line-level ignore
            if (isLineIgnored(ignoreDirectives, lineNumber, 'security')) {
              continue;
            }

            // Check if it's in a comment
            const line = lines[lineNumber - 1] ?? '';
            const trimmedLine = line.trim();
            if (trimmedLine.startsWith('//') || trimmedLine.startsWith('*') || trimmedLine.startsWith('/*')) {
              continue;
            }

            findings.push({
              id: `security-${pattern.name}-${findings.length + 1}`,
              type: `security-${pattern.name}`,
              message: pattern.message,
              file: filePath,
              line: lineNumber,
              severity: pattern.severity,
              metadata: {
                pattern: pattern.name,
                match: match[0].substring(0, 50),
              },
            });
          }
        }
      } catch {
        // Skip files that can't be read
      }
    }

    return {
      analyzer: 'security',
      findings,
      stats: {
        filesAnalyzed: context.files.length,
      },
      duration: Date.now() - startTime,
    };
  },
};
