import fs from 'node:fs';
import path from 'node:path';

export interface LoadedArxEnv {
  publicEnv: Record<string, string>;
  privateEnv: Record<string, string>;
  allEnv: Record<string, string>;
}

const PUBLIC_ENV_PREFIX = 'ARX_PUBLIC_';

function parseEnvContent(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    if (!/^[A-Z0-9_]+$/i.test(key)) continue;
    let val = trimmed.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

export function loadArxProjectEnv(projectDir: string): LoadedArxEnv {
  const merged: Record<string, string> = {};
  for (const name of ['.env', '.env.local']) {
    const full = path.join(projectDir, name);
    if (fs.existsSync(full) && fs.statSync(full).isFile()) {
      Object.assign(merged, parseEnvContent(fs.readFileSync(full, 'utf8')));
    }
  }
  const publicEnv: Record<string, string> = {};
  const privateEnv: Record<string, string> = {};
  for (const [k, v] of Object.entries(merged)) {
    if (k.startsWith(PUBLIC_ENV_PREFIX)) {
      publicEnv[k] = v;
    } else {
      privateEnv[k] = v;
    }
  }
  return { publicEnv, privateEnv, allEnv: merged };
}

export function detectClientSecretLeaks(
  source: string,
  privateEnv: Record<string, string>,
): string[] {
  const leaks = new Set<string>();
  const re = /\benv\(\s*["']([^"']+)["']\s*\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source)) !== null) {
    const key = m[1].trim();
    if (!key.startsWith(PUBLIC_ENV_PREFIX) || Object.prototype.hasOwnProperty.call(privateEnv, key)) {
      if (!key.startsWith(PUBLIC_ENV_PREFIX)) {
        leaks.add(key);
      }
    }
  }
  return Array.from(leaks);
}
