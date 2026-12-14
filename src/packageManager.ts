import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  ARX_CONFIG_FILENAME,
  hasStdProjectConfig,
  resolveSafeFileInProject,
  resolveSafeWorkspaceRoot,
} from './projectSecurity';
import {
  loadOfficialStdPackages,
  resolveOfficialStdPackage,
  type OfficialStdPackageDef,
} from './stdRegistryData';

export interface ArxPackageLockEntry {
  id: string;
  version: string;
  sha256: string;
  files: string[];
  installedAt: string;
}

export interface ArxPackageLockFile {
  lockVersion: 1;
  packages: Record<string, ArxPackageLockEntry>;
}

export interface PackageActionResult {
  ok: boolean;
  installed: string[];
  error?: string;
}

const PACKAGES_DIR = '.arx_packages';
const LOCK_REL = `${PACKAGES_DIR}/lock.json`;

function sha256Hex(content: string): string {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

function readLockFile(projectDir: string): ArxPackageLockFile {
  const lockPath = path.join(projectDir, LOCK_REL);
  if (!fs.existsSync(lockPath)) return { lockVersion: 1, packages: {} };
  try {
    const parsed = JSON.parse(fs.readFileSync(lockPath, 'utf8')) as Partial<ArxPackageLockFile>;
    if (parsed && typeof parsed.packages === 'object' && parsed.packages) {
      return { lockVersion: 1, packages: parsed.packages };
    }
  } catch {
    // Fall through
  }
  return { lockVersion: 1, packages: {} };
}

function writeLockFile(projectDir: string, lock: ArxPackageLockFile): void {
  const lockPath = resolveSafeFileInProject(projectDir, LOCK_REL);
  fs.mkdirSync(path.dirname(lockPath), { recursive: true });
  fs.writeFileSync(lockPath, `${JSON.stringify(lock, null, 2)}\n`, 'utf8');
}

function syncConfigPackagesList(projectDir: string, pkgIds: string[]): void {
  const cfgPath = path.join(projectDir, ARX_CONFIG_FILENAME);
  if (!fs.existsSync(cfgPath)) return;
  const raw = fs.readFileSync(cfgPath, 'utf8');
  const sorted = [...pkgIds].sort();
  const line = `packages = ${JSON.stringify(sorted)}`;
  const next = /^\s*packages\s*=.*/m.test(raw)
    ? raw.replace(/^\s*packages\s*=.*/m, line)
    : `${raw.trimEnd()}\n${line}\n`;
  fs.writeFileSync(cfgPath, next, 'utf8');
}

export function listOfficialArxPackages(): OfficialStdPackageDef[] {
  return Object.values(loadOfficialStdPackages());
}

export function listInstalledArxPackages(projectDirRaw?: string): ArxPackageLockEntry[] {
  try {
    const projectDir = resolveSafeWorkspaceRoot(projectDirRaw);
    return Object.values(readLockFile(projectDir).packages);
  } catch {
    return [];
  }
}

export function addArxPackages(rawNames: string[], projectDirRaw?: string): PackageActionResult {
  try {
    const projectDir = resolveSafeWorkspaceRoot(projectDirRaw);
    if (!hasStdProjectConfig(projectDir)) {
      return {
        ok: false,
        installed: [],
        error: `No ${ARX_CONFIG_FILENAME} found in ${projectDir}. Run 'std init' or 'npx @arqify/arxstd my-app' first.`,
      };
    }
    if (rawNames.length === 0) {
      return {
        ok: false,
        installed: [],
        error: 'Specify at least one package, e.g. std add std_motion std_lucide',
      };
    }

    const lock = readLockFile(projectDir);
    const added: string[] = [];

    for (const raw of rawNames) {
      const def = resolveOfficialStdPackage(raw);
      if (!def) {
        return {
          ok: false,
          installed: added,
          error: `Unknown ARX package '${raw}'. Browse official packages at https://arqify.com/packages`,
        };
      }
      const pkgDir = resolveSafeFileInProject(projectDir, `${PACKAGES_DIR}/${def.id}`);
      fs.mkdirSync(pkgDir, { recursive: true });
      fs.writeFileSync(path.join(pkgDir, 'manifest.json'), def.manifestRaw, 'utf8');
      fs.writeFileSync(path.join(pkgDir, 'README.md'), def.readmeRaw, 'utf8');
      fs.writeFileSync(path.join(pkgDir, 'index.arx'), def.arxStub, 'utf8');
      fs.writeFileSync(path.join(pkgDir, 'runtime.js'), def.runtimeJs, 'utf8');

      lock.packages[def.id] = {
        id: def.id,
        version: def.version,
        sha256: sha256Hex(def.runtimeJs),
        files: ['manifest.json', 'README.md', 'index.arx', 'runtime.js'],
        installedAt: new Date().toISOString(),
      };
      added.push(def.id);
    }

    writeLockFile(projectDir, lock);
    syncConfigPackagesList(projectDir, Object.keys(lock.packages));
    return { ok: true, installed: added };
  } catch (err) {
    return {
      ok: false,
      installed: [],
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export function removeArxPackage(rawName: string, projectDirRaw?: string): PackageActionResult {
  try {
    const projectDir = resolveSafeWorkspaceRoot(projectDirRaw);
    const def = resolveOfficialStdPackage(rawName);
    if (!def) {
      return { ok: false, installed: [], error: `Unknown ARX package '${rawName}'.` };
    }
    const lock = readLockFile(projectDir);
    delete lock.packages[def.id];
    const pkgDir = resolveSafeFileInProject(projectDir, `${PACKAGES_DIR}/${def.id}`);
    if (fs.existsSync(pkgDir)) {
      fs.rmSync(pkgDir, { recursive: true, force: true });
    }
    writeLockFile(projectDir, lock);
    syncConfigPackagesList(projectDir, Object.keys(lock.packages));
    return { ok: true, installed: [def.id] };
  } catch (err) {
    return {
      ok: false,
      installed: [],
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export function loadInstalledPackageRuntimes(projectDir: string, source: string): {
  packageIds: string[];
  runtimeBundleJs: string;
} {
  const catalog = loadOfficialStdPackages();
  const needed = new Set<string>();
  const lock = readLockFile(projectDir);
  for (const id of Object.keys(lock.packages)) {
    const def = resolveOfficialStdPackage(id);
    if (def) needed.add(def.id);
  }
  for (const def of Object.values(catalog)) {
    const names = [def.id, ...def.aliases];
    if (names.some((n) => source.includes(n))) {
      needed.add(def.id);
    }
  }

  const chunks: string[] = [];
  const ids = Array.from(needed);
  for (const id of ids) {
    const def = catalog[id];
    if (!def) continue;
    const lockEntry = lock.packages[id];
    const localRuntimePath = path.join(projectDir, PACKAGES_DIR, id, 'runtime.js');
    if (lockEntry && fs.existsSync(localRuntimePath)) {
      const diskJs = fs.readFileSync(localRuntimePath, 'utf8');
      if (sha256Hex(diskJs) === lockEntry.sha256) {
        chunks.push(diskJs);
        continue;
      }
    }
    chunks.push(def.runtimeJs);
  }

  return {
    packageIds: ids,
    runtimeBundleJs: chunks.join('\n'),
  };
}
