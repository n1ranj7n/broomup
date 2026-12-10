// Copies the pure shared modules into supabase/functions/_shared/core so Deno edge functions use the
// exact same parser, routing and points logic as the apps (and the unit tests).
// Rewrites extensionless relative imports to .ts for Deno. Run after editing packages/shared: npm run sync:functions
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const FILES = ['types', 'constants', 'geo', 'ai', 'routing', 'points', 'tokens', 'theme'];
const src = 'packages/shared/src';
const out = 'supabase/functions/_shared/core';
mkdirSync(out, { recursive: true });
for (const f of FILES) {
  const code = readFileSync(join(src, `${f}.ts`), 'utf8').replace(/from '(\.\/[\w-]+)'/g, "from '$1.ts'");
  writeFileSync(join(out, `${f}.ts`), `// GENERATED from packages/shared/src/${f}.ts by scripts/sync-shared-to-functions.mjs. Do not edit.\n${code}`);
}
writeFileSync(join(out, 'mod.ts'), `// GENERATED. Barrel for edge functions.\n${FILES.map((f) => `export * from './${f}.ts';`).join('\n')}\n`);
console.log(`synced ${FILES.length} shared modules into ${out}`);
