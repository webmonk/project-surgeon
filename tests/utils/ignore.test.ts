import { describe, it, expect } from 'vitest';
import {
  parseIgnoreDirectives,
  isLineIgnored,
  isFileIgnored,
} from '../../src/utils/ignore.js';

describe('parseIgnoreDirectives', () => {
  it('should parse surgeon-ignore-next-line comment', () => {
    const content = `
const a = 1;
// surgeon-ignore-next-line
export const unused = 2;
const b = 3;
`;
    const directives = parseIgnoreDirectives(content);

    // Line 4 (export const unused) should be ignored
    expect(directives.ignoredLines.get(4)).toBe('*');
    expect(directives.ignoredLines.size).toBe(1);
    expect(directives.ignoreFile).toBeNull();
  });

  it('should parse surgeon-ignore-next-line with specific analyzer', () => {
    const content = `
// surgeon-ignore-next-line deadcode
export const unused = 1;
`;
    const directives = parseIgnoreDirectives(content);

    expect(directives.ignoredLines.get(3)).toBe('deadcode');
  });

  it('should parse surgeon-ignore-file comment', () => {
    const content = `
// surgeon-ignore-file
export const a = 1;
export const b = 2;
`;
    const directives = parseIgnoreDirectives(content);

    expect(directives.ignoreFile).toBe('*');
  });

  it('should parse surgeon-ignore-file with specific analyzer', () => {
    const content = `
// surgeon-ignore-file size
function largeFunction() {
  // lots of code
}
`;
    const directives = parseIgnoreDirectives(content);

    expect(directives.ignoreFile).toBe('size');
  });

  it('should handle multiple ignore comments', () => {
    const content = `
// surgeon-ignore-next-line
const a = 1;
const b = 2;
// surgeon-ignore-next-line deadcode
const c = 3;
`;
    const directives = parseIgnoreDirectives(content);

    expect(directives.ignoredLines.get(3)).toBe('*');
    expect(directives.ignoredLines.get(6)).toBe('deadcode');
    expect(directives.ignoredLines.size).toBe(2);
  });
});

describe('isLineIgnored', () => {
  it('should return true for ignored line with wildcard', () => {
    const directives = {
      ignoredLines: new Map([[5, '*']]),
      ignoreFile: null,
    };

    expect(isLineIgnored(directives, 5, 'deadcode')).toBe(true);
    expect(isLineIgnored(directives, 5, 'size')).toBe(true);
    expect(isLineIgnored(directives, 4, 'deadcode')).toBe(false);
  });

  it('should return true for ignored line with specific analyzer', () => {
    const directives = {
      ignoredLines: new Map([[5, 'deadcode']]),
      ignoreFile: null,
    };

    expect(isLineIgnored(directives, 5, 'deadcode')).toBe(true);
    expect(isLineIgnored(directives, 5, 'size')).toBe(false);
  });
});

describe('isFileIgnored', () => {
  it('should return true for ignored file with wildcard', () => {
    const directives = {
      ignoredLines: new Map(),
      ignoreFile: '*',
    };

    expect(isFileIgnored(directives, 'deadcode')).toBe(true);
    expect(isFileIgnored(directives, 'size')).toBe(true);
  });

  it('should return true for ignored file with specific analyzer', () => {
    const directives = {
      ignoredLines: new Map(),
      ignoreFile: 'size',
    };

    expect(isFileIgnored(directives, 'size')).toBe(true);
    expect(isFileIgnored(directives, 'deadcode')).toBe(false);
  });

  it('should return false for non-ignored file', () => {
    const directives = {
      ignoredLines: new Map(),
      ignoreFile: null,
    };

    expect(isFileIgnored(directives, 'deadcode')).toBe(false);
  });
});
