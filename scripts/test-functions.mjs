// Runs the Deno unit tests and typechecks for the edge functions. Needs Deno 2 (https://deno.com) on PATH,
// or falls back to `npx deno` (npm package "deno").
import { spawnSync } from 'node:child_process';
const run = (args) => {
  let r = spawnSync('deno', args, { stdio: 'inherit', cwd: 'supabase/functions', shell: process.platform === 'win32' });
  if (r.error) r = spawnSync('npx', ['--yes', 'deno@2', ...args], { stdio: 'inherit', cwd: 'supabase/functions', shell: process.platform === 'win32' });
  if (r.status !== 0) process.exit(r.status ?? 1);
};
run(['check', '--config', 'deno.json', 'analyze-report/index.ts', 'whatsapp-webhook/index.ts', 'notify-whatsapp/index.ts']);
run(['test', '--config', 'deno.json', '--allow-env', '_shared/shared_test.ts']);
