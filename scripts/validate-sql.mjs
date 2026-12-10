// Cross-platform entry for `npm run validate:sql`. The validator needs local Postgres server binaries and bash
// (Linux, macOS or WSL). On Windows without WSL it explains and exits cleanly instead of failing cryptically.
import { spawnSync } from 'node:child_process';
if (process.platform === 'win32') {
  console.log('validate:sql needs Postgres server binaries + bash. Run it inside WSL (wsl npm run validate:sql), or skip it:');
  console.log('it only re-checks the migrations locally; Supabase itself will apply them with `supabase db push`.');
  process.exit(0);
}
const r = spawnSync('bash', ['scripts/validate-sql.sh'], { stdio: 'inherit' });
process.exit(r.status ?? 1);
