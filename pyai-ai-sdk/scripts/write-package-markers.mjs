import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

writeFileSync(
  join(import.meta.dirname, '..', 'dist', 'esm', 'package.json'),
  JSON.stringify({ type: 'module' }, null, 2) + '\n',
);
writeFileSync(
  join(import.meta.dirname, '..', 'dist', 'cjs', 'package.json'),
  JSON.stringify({ type: 'commonjs' }, null, 2) + '\n',
);
