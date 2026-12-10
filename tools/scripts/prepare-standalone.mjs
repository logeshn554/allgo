import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const requestedApps = process.argv.slice(2);
const apps = requestedApps.length > 0 ? requestedApps : ['admin', 'customer', 'merchant', 'driver'];

for (const app of apps) {
  const appDir = join(process.cwd(), 'apps', 'web', app);
  const nextDir = join(appDir, '.next');
  const standaloneAppDir = join(nextDir, 'standalone', 'apps', 'web', app);

  if (!existsSync(standaloneAppDir)) {
    console.warn(`[prepare-standalone] Skipping web-${app}: ${standaloneAppDir} not found`);
    continue;
  }

  const staticSrc = join(nextDir, 'static');
  const staticDest = join(standaloneAppDir, '.next', 'static');
  if (existsSync(staticSrc)) {
    mkdirSync(join(standaloneAppDir, '.next'), { recursive: true });
    cpSync(staticSrc, staticDest, { recursive: true, force: true });
  }

  const publicSrc = join(appDir, 'public');
  const publicDest = join(standaloneAppDir, 'public');
  if (existsSync(publicSrc)) {
    cpSync(publicSrc, publicDest, { recursive: true, force: true });
  }

  console.log(`[prepare-standalone] Ready: apps/web/${app} standalone bundle`);
}
