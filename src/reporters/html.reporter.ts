import { writeFile, mkdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import type { Reporter, AnalysisResults, SurgeonConfig, Finding } from '../types/index.js';
import { formatDuration } from '../utils/format.js';

/**
 * Reporter that generates an HTML report
 */
export const htmlReporter: Reporter = {
  name: 'html',
  format: 'html',

  async generate(results: AnalysisResults, config: SurgeonConfig): Promise<void> {
    const html = generateHtml(results, config);
    const outputPath = join(config.rootDir, config.outputDir, 'report.html');

    await mkdir(dirname(outputPath), { recursive: true });
    await writeFile(outputPath, html, 'utf-8');

    console.log(`HTML report generated: ${outputPath}`);
  },
};

function generateHtml(results: AnalysisResults, config: SurgeonConfig): string {
  const errorCount = results.results.flatMap((r) =>
    r.findings.filter((f) => f.severity === 'error')
  ).length;
  const warningCount = results.results.flatMap((r) =>
    r.findings.filter((f) => f.severity === 'warning')
  ).length;
  const infoCount = results.results.flatMap((r) =>
    r.findings.filter((f) => f.severity === 'info')
  ).length;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Surgeon Analysis Report</title>
  <style>
    :root {
      --color-bg: #0d1117;
      --color-bg-secondary: #161b22;
      --color-border: #30363d;
      --color-text: #c9d1d9;
      --color-text-secondary: #8b949e;
      --color-error: #f85149;
      --color-warning: #d29922;
      --color-info: #58a6ff;
      --color-success: #3fb950;
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif;
      background: var(--color-bg);
      color: var(--color-text);
      line-height: 1.5;
      padding: 2rem;
    }

    .container {
      max-width: 1200px;
      margin: 0 auto;
    }

    header {
      margin-bottom: 2rem;
      padding-bottom: 1rem;
      border-bottom: 1px solid var(--color-border);
    }

    h1 {
      font-size: 1.75rem;
      font-weight: 600;
      margin-bottom: 0.5rem;
    }

    .meta {
      color: var(--color-text-secondary);
      font-size: 0.875rem;
    }

    .summary {
      display: flex;
      gap: 1rem;
      margin-bottom: 2rem;
      flex-wrap: wrap;
    }

    .summary-card {
      background: var(--color-bg-secondary);
      border: 1px solid var(--color-border);
      border-radius: 6px;
      padding: 1rem 1.5rem;
      min-width: 120px;
    }

    .summary-card.error { border-color: var(--color-error); }
    .summary-card.warning { border-color: var(--color-warning); }
    .summary-card.info { border-color: var(--color-info); }
    .summary-card.success { border-color: var(--color-success); }

    .summary-value {
      font-size: 2rem;
      font-weight: 600;
    }

    .summary-card.error .summary-value { color: var(--color-error); }
    .summary-card.warning .summary-value { color: var(--color-warning); }
    .summary-card.info .summary-value { color: var(--color-info); }
    .summary-card.success .summary-value { color: var(--color-success); }

    .summary-label {
      color: var(--color-text-secondary);
      font-size: 0.875rem;
    }

    .analyzer-section {
      margin-bottom: 2rem;
    }

    .analyzer-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0.75rem 1rem;
      background: var(--color-bg-secondary);
      border: 1px solid var(--color-border);
      border-radius: 6px 6px 0 0;
      cursor: pointer;
    }

    .analyzer-header:hover {
      background: #1f252d;
    }

    .analyzer-name {
      font-weight: 600;
      text-transform: uppercase;
      font-size: 0.875rem;
      letter-spacing: 0.05em;
    }

    .analyzer-count {
      background: var(--color-border);
      padding: 0.125rem 0.5rem;
      border-radius: 10px;
      font-size: 0.75rem;
    }

    .findings-list {
      border: 1px solid var(--color-border);
      border-top: none;
      border-radius: 0 0 6px 6px;
    }

    .finding {
      padding: 0.75rem 1rem;
      border-bottom: 1px solid var(--color-border);
      display: flex;
      gap: 0.75rem;
      align-items: flex-start;
    }

    .finding:last-child {
      border-bottom: none;
    }

    .finding:hover {
      background: var(--color-bg-secondary);
    }

    .severity-icon {
      width: 20px;
      height: 20px;
      flex-shrink: 0;
      margin-top: 2px;
    }

    .severity-icon.error { color: var(--color-error); }
    .severity-icon.warning { color: var(--color-warning); }
    .severity-icon.info { color: var(--color-info); }

    .finding-content {
      flex: 1;
    }

    .finding-message {
      margin-bottom: 0.25rem;
    }

    .finding-location {
      color: var(--color-text-secondary);
      font-size: 0.75rem;
      font-family: monospace;
    }

    .finding-type {
      background: var(--color-border);
      padding: 0.125rem 0.375rem;
      border-radius: 3px;
      font-size: 0.75rem;
      color: var(--color-text-secondary);
    }

    .no-findings {
      padding: 2rem;
      text-align: center;
      color: var(--color-success);
    }

    .collapsible-content {
      display: block;
    }

    .collapsible-content.collapsed {
      display: none;
    }

    footer {
      margin-top: 2rem;
      padding-top: 1rem;
      border-top: 1px solid var(--color-border);
      text-align: center;
      color: var(--color-text-secondary);
      font-size: 0.75rem;
    }

    @media (max-width: 640px) {
      body {
        padding: 1rem;
      }

      .summary {
        flex-direction: column;
      }

      .summary-card {
        width: 100%;
      }
    }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <h1>Surgeon Analysis Report</h1>
      <div class="meta">
        Generated on ${new Date(results.timestamp).toLocaleString()} &bull;
        Duration: ${formatDuration(results.duration)} &bull;
        Root: ${config.rootDir}
      </div>
    </header>

    <div class="summary">
      ${errorCount > 0 ? `
      <div class="summary-card error">
        <div class="summary-value">${errorCount}</div>
        <div class="summary-label">Errors</div>
      </div>
      ` : ''}
      ${warningCount > 0 ? `
      <div class="summary-card warning">
        <div class="summary-value">${warningCount}</div>
        <div class="summary-label">Warnings</div>
      </div>
      ` : ''}
      ${infoCount > 0 ? `
      <div class="summary-card info">
        <div class="summary-value">${infoCount}</div>
        <div class="summary-label">Info</div>
      </div>
      ` : ''}
      ${results.totalFindings === 0 ? `
      <div class="summary-card success">
        <div class="summary-value">0</div>
        <div class="summary-label">Issues</div>
      </div>
      ` : ''}
    </div>

    ${results.results.map((result) => generateAnalyzerSection(result)).join('\n')}

    <footer>
      Generated by <strong>Surgeon CLI</strong>
    </footer>
  </div>

  <script>
    document.querySelectorAll('.analyzer-header').forEach(header => {
      header.addEventListener('click', () => {
        const content = header.nextElementSibling;
        content.classList.toggle('collapsed');
      });
    });
  </script>
</body>
</html>`;
}

function generateAnalyzerSection(result: { analyzer: string; findings: Finding[] }): string {
  if (result.findings.length === 0) {
    return '';
  }

  return `
    <div class="analyzer-section">
      <div class="analyzer-header">
        <span class="analyzer-name">${result.analyzer}</span>
        <span class="analyzer-count">${result.findings.length}</span>
      </div>
      <div class="findings-list collapsible-content">
        ${result.findings.map((finding) => generateFinding(finding)).join('\n')}
      </div>
    </div>
  `;
}

function generateFinding(finding: Finding): string {
  const icon = getSeverityIcon(finding.severity);
  const location = finding.line ? `${finding.file}:${finding.line}` : finding.file;

  return `
    <div class="finding">
      <div class="severity-icon ${finding.severity}">${icon}</div>
      <div class="finding-content">
        <div class="finding-message">${escapeHtml(finding.message)}</div>
        <div class="finding-location">${escapeHtml(location)}</div>
      </div>
      <span class="finding-type">${formatType(finding.type)}</span>
    </div>
  `;
}

function getSeverityIcon(severity: string): string {
  switch (severity) {
    case 'error':
      return `<svg viewBox="0 0 16 16" fill="currentColor"><path d="M8 0a8 8 0 1 0 0 16A8 8 0 0 0 8 0zm0 14.5a6.5 6.5 0 1 1 0-13 6.5 6.5 0 0 1 0 13zM7 4h2v5H7V4zm0 6h2v2H7v-2z"/></svg>`;
    case 'warning':
      return `<svg viewBox="0 0 16 16" fill="currentColor"><path d="M8.22 1.754a.25.25 0 0 0-.44 0L1.698 13.132a.25.25 0 0 0 .22.368h12.164a.25.25 0 0 0 .22-.368L8.22 1.754zm-1.763-.707c.659-1.234 2.427-1.234 3.086 0l6.082 11.378A1.75 1.75 0 0 1 14.082 15H1.918a1.75 1.75 0 0 1-1.543-2.575L6.457 1.047zM9 11a1 1 0 1 1-2 0 1 1 0 0 1 2 0zm-.25-5.25a.75.75 0 0 0-1.5 0v2.5a.75.75 0 0 0 1.5 0v-2.5z"/></svg>`;
    default:
      return `<svg viewBox="0 0 16 16" fill="currentColor"><path d="M8 0a8 8 0 1 0 0 16A8 8 0 0 0 8 0zm0 14.5a6.5 6.5 0 1 1 0-13 6.5 6.5 0 0 1 0 13zM7 6h2v6H7V6zm0-3h2v2H7V3z"/></svg>`;
  }
}

function formatType(type: string): string {
  return type
    .split('-')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
