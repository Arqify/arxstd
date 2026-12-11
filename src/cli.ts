import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runArx } from './runtime';

const fileArg = process.argv[2];
if (!fileArg) {
  console.log('Usage: npx tsx src/cli.ts <file.arx>');
  process.exit(1);
}

const source = readFileSync(resolve(fileArg), 'utf8');
const result = runArx(source);

for (const entry of result.output) {
  const prefix = entry.level === 'warn' ? '[warn] ' : entry.level === 'error' ? '[error] ' : '';
  console.log(`${prefix}${entry.message}`);
}

if (!result.ok) {
  process.exit(1);
}
