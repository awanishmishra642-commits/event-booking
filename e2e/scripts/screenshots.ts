/** Regenerates docs/screenshots/*.png (cross-platform way to set SCREENSHOTS=1). */
import { spawnSync } from 'node:child_process';

const result = spawnSync('npx playwright test', {
  shell: true,
  stdio: 'inherit',
  env: { ...process.env, SCREENSHOTS: '1' },
});
process.exit(result.status ?? 1);
