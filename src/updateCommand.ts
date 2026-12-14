import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const PKG_NAME = '@arqify/arxstd';
const REGISTRY_LATEST_URL = 'https://registry.npmjs.org/%40arqify%2Farxstd/latest';

export interface UpdateCheckResult {
  ok: boolean;
  currentVersion: string;
  latestVersion: string | null;
  updateAvailable: boolean;
  error?: string;
}

export function getInstalledCliVersion(): string {
  try {
    const pkgPath = path.resolve(__dirname, '..', 'package.json');
    const raw = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { version?: string };
    return typeof raw.version === 'string' && raw.version.trim() ? raw.version.trim() : '1.3.0';
  } catch {
    return '1.3.0';
  }
}

export function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('-')[0].split('.').map((n) => Number.parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('-')[0].split('.').map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i += 1) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}

export async function checkForCliUpdate(): Promise<UpdateCheckResult> {
  const currentVersion = getInstalledCliVersion();
  try {
    const res = await fetch(REGISTRY_LATEST_URL, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      return {
        ok: false,
        currentVersion,
        latestVersion: null,
        updateAvailable: false,
        error: `Registry responded with HTTP ${res.status}`,
      };
    }
    const data = (await res.json()) as { version?: unknown };
    const latestVersion = typeof data.version === 'string' ? data.version.trim() : null;
    if (!latestVersion) {
      return {
        ok: false,
        currentVersion,
        latestVersion: null,
        updateAvailable: false,
        error: 'Invalid version metadata from npm registry.',
      };
    }
    return {
      ok: true,
      currentVersion,
      latestVersion,
      updateAvailable: compareSemver(latestVersion, currentVersion) > 0,
    };
  } catch (err) {
    return {
      ok: false,
      currentVersion,
      latestVersion: null,
      updateAvailable: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function runCliUpdate(options: { checkOnly?: boolean; force?: boolean } = {}): Promise<number> {
  const check = await checkForCliUpdate();
  console.log(`Current ARX CLI: v${check.currentVersion} (${PKG_NAME})`);
  if (!check.ok || !check.latestVersion) {
    console.error(`Update check failed: ${check.error ?? 'Unable to reach npm registry.'}`);
    return 1;
  }
  console.log(`Latest on npm:   v${check.latestVersion}`);

  if (!check.updateAvailable && !options.force) {
    console.log('You are already on the latest version of ARX CLI.');
    return 0;
  }

  if (options.checkOnly) {
    console.log(`Update available: v${check.currentVersion} -> v${check.latestVersion}`);
    console.log('Run "std update" or "arx update" to install.');
    return 0;
  }

  console.log(`Updating ${PKG_NAME} to v${check.latestVersion}...`);
  const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const result = spawnSync(npmCmd, ['install', '-g', `${PKG_NAME}@latest`], {
    stdio: 'inherit',
    shell: false,
  });

  if (result.error) {
    console.error(`Update failed: ${result.error.message}`);
    return 1;
  }
  if (result.status !== 0) {
    console.error(`npm exited with code ${result.status ?? 1}.`);
    return result.status ?? 1;
  }
  console.log(`Successfully updated ${PKG_NAME} to v${check.latestVersion}.`);
  return 0;
}
