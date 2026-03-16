// Entry point - imports used modules
import { helper } from './utils/helper.js';
import { formatMessage } from './utils/format.js';

export function main(): void {
  const message = formatMessage('Hello');
  console.log(helper(message));
}

main();
