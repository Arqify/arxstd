import fs from 'node:fs';
import path from 'node:path';

const SAFE_PROJECT_NAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/;
const WINDOWS_RESERVED_RE = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

export function validateProjectName(rawName: string): { ok: true; name: string } | { ok: false; error: string } {
  const name = rawName.trim();
  if (!name) return { ok: false, error: 'Project name is required.' };
  if (!SAFE_PROJECT_NAME_RE.test(name)) {
    return {
      ok: false,
      error: `Invalid project name '${name}'. Use 1-64 alphanumeric characters, hyphens, or underscores.`,
    };
  }
  if (WINDOWS_RESERVED_RE.test(name)) {
    return { ok: false, error: `Reserved OS device name '${name}' cannot be used as a project name.` };
  }
  return { ok: true, name };
}

export function resolveSafeWorkspaceRoot(rawDir?: string): string {
  const resolved = path.resolve(rawDir?.trim() || process.cwd());
  const parsed = path.parse(resolved);
  if (resolved === parsed.root) {
    throw new Error('Refusing to operate directly on filesystem root.');
  }
  return resolved;
}

export function isPathInsideBase(baseDir: string, candidatePath: string): boolean {
  const normBase = path.resolve(baseDir);
  const normCandidate = path.resolve(candidatePath);
  const rel = path.relative(normBase, normCandidate);
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

export function resolveSafeProjectDir(workspaceDir: string, projectName: string): string {
  const checked = validateProjectName(projectName);
  if (!checked.ok) throw new Error(checked.error);
  const base = resolveSafeWorkspaceRoot(workspaceDir);
  const target = path.resolve(base, checked.name);
  if (!isPathInsideBase(base, target)) {
    throw new Error(`Security violation: project path escapes workspace '${base}'.`);
  }
  if (fs.existsSync(target)) {
    const realBase = fs.realpathSync(base);
    const realTarget = fs.realpathSync(target);
    if (!isPathInsideBase(realBase, realTarget)) {
      throw new Error('Security violation: symlink escapes workspace boundary.');
    }
  }
  return target;
}

export function resolveSafeFileInProject(projectDir: string, relativePath: string): string {
  const cleanRel = relativePath.trim().replace(/\\/g, '/').replace(/^\/+/, '');
  if (!cleanRel || cleanRel.includes('\0') || cleanRel.includes('..')) {
    throw new Error(`Unsafe relative path '${relativePath}'.`);
  }
  const target = path.resolve(projectDir, cleanRel);
  if (!isPathInsideBase(projectDir, target)) {
    throw new Error(`Security violation: file path '${relativePath}' escapes project root.`);
  }
  return target;
}

export const ARX_CONFIG_FILENAME = '.config.std';

export function hasStdProjectConfig(dir: string): boolean {
  if (!fs.existsSync(dir)) return false;
  const stat = fs.lstatSync(dir);
  if (!stat.isDirectory() || stat.isSymbolicLink()) return false;
  const cfgPath = path.join(dir, ARX_CONFIG_FILENAME);
  return fs.existsSync(cfgPath) && fs.statSync(cfgPath).isFile();
}

export function isVerifiedArxProjectDir(dir: string): boolean {
  if (!fs.existsSync(dir)) return false;
  const stat = fs.lstatSync(dir);
  if (!stat.isDirectory() || stat.isSymbolicLink()) return false;
  const stdConfigPath = path.join(dir, ARX_CONFIG_FILENAME);
  const legacyConfigPath = path.join(dir, '.config');
  const configPath = fs.existsSync(stdConfigPath) ? stdConfigPath : legacyConfigPath;
  const appPath = path.join(dir, 'app.arx');
  if (!fs.existsSync(configPath) || !fs.existsSync(appPath)) return false;
  try {
    const cfg = fs.readFileSync(configPath, 'utf8');
    return cfg.includes('entry = "app.arx"') || cfg.includes('mode =');
  } catch {
    return false;
  }
}
