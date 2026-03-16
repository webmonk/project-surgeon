export function helper(input: string): string {
  return `[Helper] ${input}`;
}

// This export is unused
export function unusedHelper(): void {
  console.log('This is never used');
}
