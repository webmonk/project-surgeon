import { readFile } from 'node:fs/promises';
import type { Analyzer, AnalysisContext, AnalyzerResult, Finding } from '../types/index.js';
import { getIgnoreDirectives, isFileIgnored, isLineIgnored } from '../utils/ignore.js';

interface A11yRule {
  name: string;
  pattern: RegExp;
  message: string;
  severity: 'error' | 'warning';
  fixSuggestion?: string;
}

const A11Y_RULES: A11yRule[] = [
  // Images
  {
    name: 'img-alt',
    pattern: /<img(?![^>]*\balt\s*=)[^>]*>/gi,
    message: 'Images must have an alt attribute for screen readers',
    severity: 'error',
    fixSuggestion: 'Add alt="description" or alt="" for decorative images',
  },
  {
    name: 'img-alt-empty-string',
    pattern: /<img[^>]*\balt\s*=\s*["']\s*["'][^>]*(?!role\s*=\s*["']presentation["'])[^>]*>/gi,
    message: 'Empty alt without role="presentation" may indicate missing description',
    severity: 'warning',
    fixSuggestion: 'Add descriptive alt text or role="presentation" for decorative images',
  },

  // Links
  {
    name: 'anchor-content',
    pattern: /<a\s[^>]*>\s*<\/a>/gi,
    message: 'Anchor elements must have content',
    severity: 'error',
    fixSuggestion: 'Add text content or aria-label to the anchor',
  },
  {
    name: 'anchor-href',
    pattern: /<a(?![^>]*\bhref\s*=)[^>]*>/gi,
    message: 'Anchor elements should have an href attribute',
    severity: 'warning',
    fixSuggestion: 'Add href or use a button instead',
  },

  // Buttons
  {
    name: 'button-type',
    pattern: /<button(?![^>]*\btype\s*=)[^>]*>/gi,
    message: 'Buttons should have an explicit type attribute',
    severity: 'warning',
    fixSuggestion: 'Add type="button", type="submit", or type="reset"',
  },

  // Form elements
  {
    name: 'input-label',
    pattern: /<input(?![^>]*\b(?:aria-label|aria-labelledby|id)\s*=)[^>]*type\s*=\s*["'](?!hidden|submit|reset|button|image)["'][^>]*>/gi,
    message: 'Form inputs should have associated labels',
    severity: 'warning',
    fixSuggestion: 'Add id and associate with <label>, or add aria-label',
  },
  {
    name: 'select-label',
    pattern: /<select(?![^>]*\b(?:aria-label|aria-labelledby|id)\s*=)[^>]*>/gi,
    message: 'Select elements should have associated labels',
    severity: 'warning',
    fixSuggestion: 'Add id and associate with <label>, or add aria-label',
  },
  {
    name: 'textarea-label',
    pattern: /<textarea(?![^>]*\b(?:aria-label|aria-labelledby|id)\s*=)[^>]*>/gi,
    message: 'Textarea elements should have associated labels',
    severity: 'warning',
    fixSuggestion: 'Add id and associate with <label>, or add aria-label',
  },

  // Interactive elements
  {
    name: 'onclick-keyboard',
    pattern: /<(?:div|span|p)[^>]*\bonClick\s*=[^>]*(?!\bonKeyDown|\bonKeyUp|\bonKeyPress|\btabIndex)[^>]*>/gi,
    message: 'Elements with onClick should be keyboard accessible',
    severity: 'warning',
    fixSuggestion: 'Add tabIndex="0" and onKeyDown handler, or use a button',
  },

  // ARIA
  {
    name: 'aria-role-valid',
    pattern: /\brole\s*=\s*["'](?!alert|alertdialog|application|article|banner|button|cell|checkbox|columnheader|combobox|complementary|contentinfo|definition|dialog|directory|document|feed|figure|form|grid|gridcell|group|heading|img|link|list|listbox|listitem|log|main|marquee|math|menu|menubar|menuitem|menuitemcheckbox|menuitemradio|meter|navigation|none|note|option|presentation|progressbar|radio|radiogroup|region|row|rowgroup|rowheader|scrollbar|search|searchbox|separator|slider|spinbutton|status|switch|tab|table|tablist|tabpanel|term|textbox|timer|toolbar|tooltip|tree|treegrid|treeitem)["']/gi,
    message: 'Invalid ARIA role value',
    severity: 'error',
    fixSuggestion: 'Use a valid ARIA role',
  },

  // Headings
  {
    name: 'heading-order',
    pattern: /<h([2-6])[^>]*>.*?<\/h\1>[\s\S]*?<h1[^>]*>/gi,
    message: 'Heading levels should be in order (h1 should come before h2-h6)',
    severity: 'warning',
    fixSuggestion: 'Ensure h1 comes first and headings are in sequential order',
  },
  {
    name: 'empty-heading',
    pattern: /<h[1-6][^>]*>\s*<\/h[1-6]>/gi,
    message: 'Headings should not be empty',
    severity: 'warning',
    fixSuggestion: 'Add content to the heading or remove it',
  },

  // Media
  {
    name: 'video-captions',
    pattern: /<video(?![^>]*\bcontrols)[^>]*>(?![\s\S]*<track\s+kind\s*=\s*["']captions["'])/gi,
    message: 'Videos should have captions track',
    severity: 'warning',
    fixSuggestion: 'Add <track kind="captions" src="...">',
  },
  {
    name: 'audio-captions',
    pattern: /<audio[^>]*>(?![\s\S]*<track\s+kind\s*=\s*["']captions["'])/gi,
    message: 'Audio should have captions or transcript',
    severity: 'warning',
    fixSuggestion: 'Provide a transcript or captions track',
  },

  // Tables
  {
    name: 'table-caption',
    pattern: /<table[^>]*>(?!\s*<caption)/gi,
    message: 'Tables should have a caption for context',
    severity: 'warning',
    fixSuggestion: 'Add <caption> element after <table>',
  },
  {
    name: 'th-scope',
    pattern: /<th(?![^>]*\bscope\s*=)[^>]*>/gi,
    message: 'Table headers should have a scope attribute',
    severity: 'warning',
    fixSuggestion: 'Add scope="col" or scope="row"',
  },

  // Auto-focus
  {
    name: 'no-autofocus',
    pattern: /\bautofocus\b/gi,
    message: 'Avoid autofocus as it can disorient screen reader users',
    severity: 'warning',
    fixSuggestion: 'Remove autofocus or ensure proper focus management',
  },

  // Positive tabindex
  {
    name: 'tabindex-positive',
    pattern: /\btabIndex\s*=\s*["']?[1-9]\d*/gi,
    message: 'Avoid positive tabindex values as they disrupt natural tab order',
    severity: 'warning',
    fixSuggestion: 'Use tabIndex="0" or "-1" instead',
  },

  // Access key
  {
    name: 'no-accesskey',
    pattern: /\baccessKey\s*=\s*["'][^"']+["']/gi,
    message: 'Access keys can conflict with assistive technology shortcuts',
    severity: 'warning',
    fixSuggestion: 'Consider removing accessKey or document them clearly',
  },
];

/**
 * Analyzer that checks accessibility (a11y) in JSX/TSX files
 */
export const a11yAnalyzer: Analyzer = {
  name: 'a11y',
  description: 'Check accessibility issues in React/JSX components',

  async analyze(context: AnalysisContext): Promise<AnalyzerResult> {
    const startTime = Date.now();
    const findings: Finding[] = [];

    // Only analyze JSX/TSX files
    const jsxFiles = context.files.filter(
      (f) => f.endsWith('.jsx') || f.endsWith('.tsx')
    );

    for (const filePath of jsxFiles) {
      // Check file-level ignore
      const ignoreDirectives = await getIgnoreDirectives(filePath);
      if (isFileIgnored(ignoreDirectives, 'a11y')) {
        continue;
      }

      try {
        const content = await readFile(filePath, 'utf-8');
        const lines = content.split('\n');

        for (const rule of A11Y_RULES) {
          // Reset regex state
          rule.pattern.lastIndex = 0;

          let match;
          while ((match = rule.pattern.exec(content)) !== null) {
            // Find line number
            const beforeMatch = content.substring(0, match.index);
            const lineNumber = beforeMatch.split('\n').length;

            // Check line-level ignore
            if (isLineIgnored(ignoreDirectives, lineNumber, 'a11y')) {
              continue;
            }

            // Skip if in a comment
            const line = lines[lineNumber - 1] ?? '';
            const trimmedLine = line.trim();
            if (
              trimmedLine.startsWith('//') ||
              trimmedLine.startsWith('*') ||
              trimmedLine.startsWith('/*') ||
              trimmedLine.startsWith('{/*')
            ) {
              continue;
            }

            findings.push({
              id: `a11y-${rule.name}-${findings.length + 1}`,
              type: `a11y-${rule.name}`,
              message: rule.message,
              file: filePath,
              line: lineNumber,
              severity: rule.severity,
              metadata: {
                rule: rule.name,
                match: match[0].substring(0, 100),
                fix: rule.fixSuggestion,
              },
            });
          }
        }
      } catch {
        // Skip files that can't be read
      }
    }

    return {
      analyzer: 'a11y',
      findings,
      stats: {
        filesAnalyzed: jsxFiles.length,
      },
      duration: Date.now() - startTime,
    };
  },
};
