import fs from 'node:fs';
import path from 'node:path';
import { resolveProjectModuleGraph } from './buildModuleGraph';
import { parseArx } from './parser';
import {
  ARX_CONFIG_FILENAME,
  isVerifiedArxProjectDir,
  resolveSafeFileInProject,
  resolveSafeProjectDir,
  resolveSafeWorkspaceRoot,
} from './projectSecurity';
import {
  buildArxProjectFiles,
  type ArxCssStyle,
  type ArxProjectTemplate,
  type ArxSyntaxStyle,
} from './projectTemplates';

export interface CreateProjectResult {
  ok: boolean;
  projectDir: string;
  files: string[];
  error?: string;
}

export interface DeleteProjectResult {
  ok: boolean;
  projectDir: string;
  error?: string;
}

export interface ProjectSummary {
  name: string;
  path: string;
  mode: string;
  arxFileCount: number;
}

export interface CheckProjectResult {
  ok: boolean;
  targetPath: string;
  errorCount: number;
  report: string;
}

export function createArxProject(options: {
  name: string;
  template?: ArxProjectTemplate;
  syntax?: ArxSyntaxStyle;
  styling?: ArxCssStyle;
  includeMcp?: boolean;
  workspaceDir?: string;
}): CreateProjectResult {
  try {
    const workspace = resolveSafeWorkspaceRoot(options.workspaceDir);
    if (!fs.existsSync(workspace)) fs.mkdirSync(workspace, { recursive: true });
    const projectDir = resolveSafeProjectDir(workspace, options.name);
    if (fs.existsSync(projectDir)) {
      return { ok: false, projectDir, files: [], error: `Directory already exists: ${projectDir}` };
    }
    const template = options.template ?? 'web';
    const filesMap = buildArxProjectFiles(options.name.trim(), template, {
      syntax: options.syntax,
      styling: options.styling,
      includeMcp: options.includeMcp,
    });
    fs.mkdirSync(projectDir, { recursive: true });
    fs.mkdirSync(path.join(projectDir, 'assets'), { recursive: true });
    fs.mkdirSync(path.join(projectDir, 'components'), { recursive: true });
    fs.mkdirSync(path.join(projectDir, 'interfaces'), { recursive: true });

    const created: string[] = [];
    for (const [relPath, content] of Object.entries(filesMap)) {
      const fullPath = resolveSafeFileInProject(projectDir, relPath);
      fs.mkdirSync(path.dirname(fullPath), { recursive: true });
      fs.writeFileSync(fullPath, content, 'utf8');
      created.push(relPath);
    }
    return { ok: true, projectDir, files: created };
  } catch (err) {
    return {
      ok: false,
      projectDir: '',
      files: [],
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export function deleteArxProject(options: {
  name: string;
  workspaceDir?: string;
  force: boolean;
}): DeleteProjectResult {
  try {
    if (!options.force) {
      return {
        ok: false,
        projectDir: '',
        error: 'Deletion blocked: pass --yes (or confirmName) to permanently delete an ARX project.',
      };
    }
    const workspace = resolveSafeWorkspaceRoot(options.workspaceDir);
    const projectDir = resolveSafeProjectDir(workspace, options.name);
    if (!fs.existsSync(projectDir)) {
      return { ok: false, projectDir, error: `Project not found: ${projectDir}` };
    }
    if (!isVerifiedArxProjectDir(projectDir)) {
      return {
        ok: false,
        projectDir,
        error: `Security refusal: '${projectDir}' is not a verified ARX project (missing .config and app.arx).`,
      };
    }
    fs.rmSync(projectDir, { recursive: true, force: false });
    return { ok: true, projectDir };
  } catch (err) {
    return {
      ok: false,
      projectDir: '',
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

function countArxFiles(dir: string): number {
  let count = 0;
  const walk = (cur: string) => {
    for (const entry of fs.readdirSync(cur, { withFileTypes: true })) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.isSymbolicLink()) continue;
      const full = path.join(cur, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.arx')) count += 1;
    }
  };
  walk(dir);
  return count;
}

export function listArxProjects(workspaceDir?: string): ProjectSummary[] {
  const workspace = resolveSafeWorkspaceRoot(workspaceDir);
  if (!fs.existsSync(workspace)) return [];
  const out: ProjectSummary[] = [];
  for (const entry of fs.readdirSync(workspace, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.isSymbolicLink() || entry.name.startsWith('.')) continue;
    const full = path.join(workspace, entry.name);
    if (!isVerifiedArxProjectDir(full)) continue;
    const stdCfgPath = path.join(full, ARX_CONFIG_FILENAME);
    const cfgPath = fs.existsSync(stdCfgPath) ? stdCfgPath : path.join(full, '.config');
    const cfg = fs.readFileSync(cfgPath, 'utf8');
    const modeMatch = /mode\s*=\s*"([^"]+)"/.exec(cfg);
    out.push({
      name: entry.name,
      path: full,
      mode: modeMatch?.[1] ?? 'website',
      arxFileCount: countArxFiles(full),
    });
  }
  return out;
}

export function initArxProjectConfig(targetDir?: string): {
  ok: boolean;
  configPath: string;
  error?: string;
} {
  try {
    const dir = resolveSafeWorkspaceRoot(targetDir);
    if (!fs.existsSync(dir)) {
      return { ok: false, configPath: '', error: `Directory does not exist: ${dir}` };
    }
    const configPath = path.join(dir, ARX_CONFIG_FILENAME);
    if (fs.existsSync(configPath)) {
      return { ok: true, configPath };
    }
    const name = path.basename(dir) || 'arx-project';
    const content = [
      `name = "${name}"`,
      'mode = "website"',
      'template = "web"',
      'entry = "app.arx"',
      'syntax = "tag"',
      'styling = "clx"',
      'version = "1.3"',
      '',
    ].join('\n');
    fs.writeFileSync(configPath, content, 'utf8');
    return { ok: true, configPath };
  } catch (err) {
    return { ok: false, configPath: '', error: err instanceof Error ? err.message : String(err) };
  }
}

export function checkArxProject(target?: string): CheckProjectResult {
  const resolved = resolveSafeWorkspaceRoot(target);
  const isSingleFile = resolved.endsWith('.arx');
  const projectDir = isSingleFile ? path.dirname(resolved) : resolved;
  const entryRel = isSingleFile ? path.basename(resolved) : 'app.arx';
  const filePath = isSingleFile ? resolved : path.join(resolved, 'app.arx');
  if (!fs.existsSync(filePath)) {
    return { ok: false, targetPath: filePath, errorCount: 1, report: `No ARX file found at ${filePath}` };
  }
  const source = fs.readFileSync(filePath, 'utf8');
  const isUiOrVideo = /<(interface|div|box|section|header)\b|@video\b|@tokens\b|^\s*import\s+/m.test(source);
  if (isUiOrVideo) {
    const graph = resolveProjectModuleGraph(projectDir, entryRel);
    if (graph.errors.length === 0) {
      return {
        ok: true,
        targetPath: filePath,
        errorCount: 0,
        report: `ARX CHECK PASSED: 0 errors across ${graph.files.length} file(s) (${filePath})`,
      };
    }
    const lines = graph.errors.map((e) => `${e.file}:${e.line} [${e.code}]: ${e.message}`);
    return { ok: false, targetPath: filePath, errorCount: graph.errors.length, report: lines.join('\n') };
  }
  const diags = parseArx(source).diagnostics;
  const errors = diags.filter((d) => d.severity === 'error');
  if (errors.length === 0) {
    return { ok: true, targetPath: filePath, errorCount: 0, report: `ARX CHECK PASSED: 0 errors (${filePath})` };
  }
  const lines = errors.map((e) => `Line ${e.line}, Col ${e.column} [${e.code}]: ${e.message}`);
  return { ok: false, targetPath: filePath, errorCount: errors.length, report: lines.join('\n') };
}
