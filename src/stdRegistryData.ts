import fs from 'node:fs';
import path from 'node:path';

export interface OfficialStdPackageDef {
  id: string;
  aliases: string[];
  version: string;
  category: string;
  description: string;
  packageDir: string;
  manifestRaw: string;
  readmeRaw: string;
  arxStub: string;
  runtimeJs: string;
}

function getPackagesRootDir(): string {
  const fromDistOrSrc = path.resolve(__dirname, '..', 'packages');
  if (fs.existsSync(fromDistOrSrc)) return fromDistOrSrc;
  return path.resolve(process.cwd(), 'packages');
}

export function loadOfficialStdPackages(): Record<string, OfficialStdPackageDef> {
  const root = getPackagesRootDir();
  const catalog: Record<string, OfficialStdPackageDef> = {};
  if (!fs.existsSync(root)) return catalog;

  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.isSymbolicLink() || entry.name.startsWith('.')) continue;
    const pkgDir = path.join(root, entry.name);
    const manifestPath = path.join(pkgDir, 'manifest.json');
    const runtimePath = path.join(pkgDir, 'runtime.js');
    if (!fs.existsSync(manifestPath) || !fs.existsSync(runtimePath)) continue;

    const manifestRaw = fs.readFileSync(manifestPath, 'utf8');
    const parsed = JSON.parse(manifestRaw) as {
      id?: string;
      version?: string;
      category?: string;
      aliases?: string[];
      description?: string;
    };
    const id = (parsed.id || entry.name).trim();
    const readmePath = path.join(pkgDir, 'README.md');
    const indexPath = path.join(pkgDir, 'index.arx');

    catalog[id] = {
      id,
      aliases: Array.isArray(parsed.aliases) ? parsed.aliases : [],
      version: parsed.version || '1.4.0',
      category: parsed.category || 'General',
      description: parsed.description || '',
      packageDir: pkgDir,
      manifestRaw,
      readmeRaw: fs.existsSync(readmePath) ? fs.readFileSync(readmePath, 'utf8') : '',
      arxStub: fs.existsSync(indexPath) ? fs.readFileSync(indexPath, 'utf8') : '',
      runtimeJs: fs.readFileSync(runtimePath, 'utf8'),
    };
  }
  return catalog;
}

export function resolveOfficialStdPackage(rawName: string): OfficialStdPackageDef | null {
  const norm = rawName.trim().toLowerCase();
  const catalog = loadOfficialStdPackages();
  if (Object.prototype.hasOwnProperty.call(catalog, norm)) {
    return catalog[norm];
  }
  for (const pkg of Object.values(catalog)) {
    if (pkg.aliases.map((a) => a.toLowerCase()).includes(norm)) return pkg;
  }
  return null;
}
