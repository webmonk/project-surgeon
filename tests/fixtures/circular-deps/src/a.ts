import { functionB } from './b.js';

export function functionA(): string {
  return `A calls ${functionB()}`;
}
