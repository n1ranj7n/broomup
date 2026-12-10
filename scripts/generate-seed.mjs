// Generates supabase/seed.sql from packages/shared/src/demoData.ts so DEMO_MODE and the database show the same data.
// Run: npm run gen:seed
import { spawnSync } from 'node:child_process';
const r = spawnSync('npx', ['tsx', 'scripts/generate-seed.ts'], { stdio: 'inherit' });
process.exit(r.status ?? 1);
