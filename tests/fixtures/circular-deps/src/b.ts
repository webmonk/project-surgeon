import { functionA } from './a.js';

export function functionB(): string {
  return `B calls ${functionA()}`;
}
