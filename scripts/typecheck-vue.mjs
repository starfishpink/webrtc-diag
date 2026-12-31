// Type-checks `.ts` and `.vue` files together.
// The project compiles with TypeScript 7 (native), which no longer ships the
// `typescript/lib/tsc` JS entry that vue-tsc drives. vue-tsc itself supports a
// TypeScript 6 host (`@typescript/typescript6`), so we hand it that tsc path
// explicitly instead of downgrading the project compiler.
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const vueTsc = require('vue-tsc');
const ts6Dir = path.dirname(require.resolve('@typescript/typescript6/package.json'));
const tscPath = require.resolve('@typescript/old/lib/tsc.js', { paths: [ts6Dir] });

vueTsc.run(tscPath);
