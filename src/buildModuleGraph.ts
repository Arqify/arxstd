import fs from 'node:fs';
import path from 'node:path';
import { tokenizeArx } from './lexer';
import { resolveSafeFileInProject } from './projectSecurity';

export interface ModuleGraphError {
  file: string;
  line: number;
  code: string;
  message: string;
}

export interface ResolvedModuleGraph {
  combinedSource: string;
  importedCss: string;
  files: string[];
  errors: ModuleGraphError[];
}

interface ComponentDef {
  name: string;
  params: string[];
  body: string;
}

const VIRTUAL_IMPORT_RE = /^(?:std\/|arx\/|std_)/i;
const STYLE_EXT_RE = /\.(?:css|scss|sass)$/i;

function sanitizeCssChunk(raw: string): string {
  return raw
    .replace(/<\/style/gi, '')
    .replace(/@import\s+[^;]+;/gi, '')
    .replace(/expression\s*\([^)]*\)/gi, '')
    .replace(/url\(\s*['"]?\s*javascript:[^)]*\)/gi, 'none')
    .trim();
}

function stripInlineStyleBlocks(source: string, cssOut: string[]): string {
  return source.replace(/<style\b[^>]*>([\s\S]*?)<\/style>/gi, (_m, body: string) => {
    const clean = sanitizeCssChunk(body);
    if (clean) cssOut.push(clean);
    return '';
  });
}

function extractImportStatements(source: string): Array<{ line: number; specifier: string }> {
  const out: Array<{ line: number; specifier: string }> = [];
  const lines = source.split(/\r?\n/);
  for (let idx = 0; idx < lines.length; idx += 1) {
    const line = lines[idx];
    const mFrom = /^\s*import\s+[\s\S]+?\s+from\s+["']([^"']+)["']\s*;?\s*$/.exec(line);
    if (mFrom) {
      out.push({ line: idx + 1, specifier: mFrom[1].trim() });
      continue;
    }
    const mSide = /^\s*import\s+["']([^"']+)["']\s*;?\s*$/.exec(line);
    if (mSide) {
      out.push({ line: idx + 1, specifier: mSide[1].trim() });
    }
  }
  return out;
}

function stripImportStatements(source: string): string {
  return source
    .replace(/^\s*import\s+[\s\S]+?\s+from\s+["'][^"']+["']\s*;?\s*$/gm, '')
    .replace(/^\s*import\s+["'][^"']+["']\s*;?\s*$/gm, '');
}

function resolveImportTarget(projectDir: string, fromFileAbs: string, specifier: string): string | null {
  const norm = specifier.replace(/\\/g, '/').trim();
  const baseDir = norm.startsWith('@/') || norm.startsWith('/') ? projectDir : path.dirname(fromFileAbs);
  const rel = norm.startsWith('@/') ? norm.slice(2) : norm.startsWith('/') ? norm.slice(1) : norm;
  const candidate = path.resolve(baseDir, rel);
  const relToProject = path.relative(projectDir, candidate).replace(/\\/g, '/');
  if (relToProject.startsWith('..') || path.isAbsolute(relToProject)) return null;
  try {
    return resolveSafeFileInProject(projectDir, relToProject);
  } catch {
    return null;
  }
}

export function resolveProjectModuleGraph(projectDir: string, entryRel = 'app.arx'): ResolvedModuleGraph {
  const visited = new Set<string>();
  const orderedSources: string[] = [];
  const cssChunks: string[] = [];
  const files: string[] = [];
  const errors: ModuleGraphError[] = [];

  const visitFile = (absPath: string) => {
    const key = path.resolve(absPath).toLowerCase();
    if (visited.has(key)) return;
    visited.add(key);

    const relLabel = path.relative(projectDir, absPath).replace(/\\/g, '/');
    const raw = fs.readFileSync(absPath, 'utf8');
    files.push(relLabel);

    if (STYLE_EXT_RE.test(absPath)) {
      const clean = sanitizeCssChunk(raw);
      if (clean) cssChunks.push(clean);
      return;
    }

    const withoutStyles = stripInlineStyleBlocks(raw, cssChunks);
    const lex = tokenizeArx(withoutStyles);
    for (const d of lex.diagnostics) {
      if (d.severity === 'error') {
        errors.push({ file: relLabel, line: d.line, code: d.code, message: d.message });
      }
    }

    const imports = extractImportStatements(withoutStyles);
    for (const imp of imports) {
      if (VIRTUAL_IMPORT_RE.test(imp.specifier)) continue;
      const targetAbs = resolveImportTarget(projectDir, absPath, imp.specifier);
      if (!targetAbs || !fs.existsSync(targetAbs) || !fs.statSync(targetAbs).isFile()) {
        errors.push({
          file: relLabel,
          line: imp.line,
          code: 'module_not_found',
          message: `Imported module '${imp.specifier}' not found.`,
        });
        continue;
      }
      visitFile(targetAbs);
    }

    const withoutImports = stripImportStatements(withoutStyles);
    orderedSources.push(withoutImports);
  };

  const entryAbs = resolveSafeFileInProject(projectDir, entryRel);
  if (!fs.existsSync(entryAbs)) {
    errors.push({
      file: entryRel,
      line: 1,
      code: 'entry_not_found',
      message: `Entry file '${entryRel}' not found in ${projectDir}.`,
    });
    return { combinedSource: '', importedCss: '', files, errors };
  }

  visitFile(entryAbs);

  // Auto-include project styles/*.{arx,css,scss,sass}, data/*.arx, and interfaces/*.arx
  // so Canvas, Preview, `arx dev`, and `arx build` resolve the exact same workspace files.
  const autoDirs: Array<{ dir: string; exts: RegExp }> = [
    { dir: 'styles', exts: /\.(?:arx|css|scss|sass)$/i },
    { dir: 'data', exts: /\.arx$/i },
    { dir: 'interfaces', exts: /\.arx$/i },
  ];
  for (const { dir: subDir, exts } of autoDirs) {
    const absSub = path.join(projectDir, subDir);
    if (!fs.existsSync(absSub) || !fs.statSync(absSub).isDirectory()) continue;
    const entries = fs.readdirSync(absSub, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (!entry.isFile() || !exts.test(entry.name) || entry.isSymbolicLink()) continue;
      visitFile(path.join(absSub, entry.name));
    }
  }

  return {
    combinedSource: orderedSources.join('\n\n'),
    importedCss: cssChunks.join('\n'),
    files,
    errors,
  };
}

function scanBalancedBlock(src: string, openBraceIdx: number): number {
  let j = openBraceIdx + 1;
  let depth = 1;
  let inStr: string | null = null;
  while (j < src.length && depth > 0) {
    const ch = src[j];
    if (inStr) {
      if (ch === '\\') {
        j += 2;
        continue;
      }
      if (ch === inStr) inStr = null;
      j += 1;
      continue;
    }
    if (ch === '/' && src[j + 1] === '/') {
      while (j < src.length && src[j] !== '\n') j += 1;
      continue;
    }
    if (ch === '/' && src[j + 1] === '*') {
      j += 2;
      while (j < src.length && !(src[j] === '*' && src[j + 1] === '/')) j += 1;
      j += 2;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      inStr = ch;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
    }
    j += 1;
  }
  return depth === 0 ? j : -1;
}

export function extractMultilineStates(source: string): Record<string, string> {
  const states: Record<string, string> = {};
  const re = /(?:^|[\r\n])\s*@?state\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source)) !== null) {
    const name = m[1];
    let i = m.index + m[0].length;
    let parenDepth = 0;
    let bracketDepth = 0;
    let braceDepth = 0;
    let inStr: string | null = null;
    const start = i;

    while (i < source.length) {
      const ch = source[i];
      if (inStr) {
        if (ch === '\\') {
          i += 2;
          continue;
        }
        if (ch === inStr) inStr = null;
        i += 1;
        continue;
      }
      if (ch === '/' && source[i + 1] === '/') {
        if (parenDepth === 0 && bracketDepth === 0 && braceDepth === 0) break;
        while (i < source.length && source[i] !== '\n') i += 1;
        continue;
      }
      if (ch === '"' || ch === "'" || ch === '`') {
        inStr = ch;
        i += 1;
        continue;
      }
      if (ch === '(') parenDepth += 1;
      else if (ch === ')') parenDepth = Math.max(0, parenDepth - 1);
      else if (ch === '[') bracketDepth += 1;
      else if (ch === ']') bracketDepth = Math.max(0, bracketDepth - 1);
      else if (ch === '{') braceDepth += 1;
      else if (ch === '}') braceDepth = Math.max(0, braceDepth - 1);
      else if ((ch === '\n' || ch === '\r' || ch === ';') && parenDepth === 0 && bracketDepth === 0 && braceDepth === 0) {
        break;
      }
      i += 1;
    }

    const expr = source.slice(start, i).trim();
    if (expr) states[name] = expr;
  }
  return states;
}

function parseComponentProps(attrStr: string): Map<string, string> {
  const props = new Map<string, string>();
  let i = 0;
  while (i < attrStr.length) {
    while (i < attrStr.length && /\s/.test(attrStr[i])) i += 1;
    if (i >= attrStr.length) break;
    const nameMatch = /^([a-zA-Z_][a-zA-Z0-9_-]*)\s*=\s*/.exec(attrStr.slice(i));
    if (!nameMatch) {
      i += 1;
      continue;
    }
    const key = nameMatch[1];
    i += nameMatch[0].length;
    if (attrStr[i] === '"' || attrStr[i] === "'") {
      const q = attrStr[i];
      i += 1;
      const start = i;
      while (i < attrStr.length && attrStr[i] !== q) {
        if (attrStr[i] === '\\') i += 2;
        else i += 1;
      }
      props.set(key, JSON.stringify(attrStr.slice(start, i)));
      i += 1;
    } else if (attrStr[i] === '{') {
      const end = scanBalancedBlock(attrStr, i);
      if (end > i) {
        props.set(key, attrStr.slice(i + 1, end - 1).trim());
        i = end;
      } else {
        break;
      }
    }
  }
  return props;
}

function substituteComponentBody(body: string, props: Map<string, string>, slotHtml: string): string {
  let out = body.replace(/<slot\s*\/>|<slot\s*><\/slot>/gi, slotHtml);
  for (const [k, rawVal] of props.entries()) {
    const unquoted =
      (rawVal.startsWith('"') && rawVal.endsWith('"')) || (rawVal.startsWith("'") && rawVal.endsWith("'"))
        ? rawVal.slice(1, -1)
        : rawVal;
    const escapedKey = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp(`\\{\\{\\s*${escapedKey}\\s*\\}\\}`, 'g'), unquoted);
    out = out.replace(new RegExp(`(\\{[^}]*?)\\b${escapedKey}\\b`, 'g'), (_m, prefix: string) => `${prefix}${rawVal}`);
  }
  return out;
}

export function extractAndExpandComponents(source: string): string {
  const defs = new Map<string, ComponentDef>();
  const declRe = /(?:^|[\r\n])\s*component\s+([A-Z][a-zA-Z0-9_]*)\s*(?:\(([^)]*)\))?\s*\{/g;
  const spansToRemove: Array<{ start: number; end: number }> = [];
  let m: RegExpExecArray | null;

  while ((m = declRe.exec(source)) !== null) {
    const name = m[1];
    const params = (m[2] ?? '')
      .split(',')
      .map((p) => p.split(':')[0].trim())
      .filter(Boolean);
    const openBraceIdx = m.index + m[0].length - 1;
    const endIdx = scanBalancedBlock(source, openBraceIdx);
    if (endIdx === -1) continue;
    const body = source.slice(openBraceIdx + 1, endIdx - 1).trim();
    defs.set(name, { name, params, body });
    spansToRemove.push({ start: m.index, end: endIdx });
    declRe.lastIndex = endIdx;
  }

  if (defs.size === 0) return source;

  let stripped = '';
  let cursor = 0;
  for (const span of spansToRemove) {
    stripped += source.slice(cursor, span.start) + '\n';
    cursor = span.end;
  }
  stripped += source.slice(cursor);

  const compNames = Array.from(defs.keys()).sort((a, b) => b.length - a.length);
  const nameAlt = compNames.join('|');
  const selfCloseRe = new RegExp(`<(${nameAlt})(?=\\s|\\/>)([^>]*?)\\/>`, 'g');
  const pairedRe = new RegExp(`<(${nameAlt})(?=\\s|>)([^>]*)>([\\s\\S]*?)<\\/\\1>`, 'g');

  let expanded = stripped;
  for (let pass = 0; pass < 16; pass += 1) {
    let changed = false;
    expanded = expanded.replace(selfCloseRe, (_full, name: string, attrStr: string) => {
      const def = defs.get(name);
      if (!def) return _full;
      changed = true;
      return substituteComponentBody(def.body, parseComponentProps(attrStr), '');
    });
    expanded = expanded.replace(pairedRe, (_full, name: string, attrStr: string, inner: string) => {
      const def = defs.get(name);
      if (!def) return _full;
      changed = true;
      return substituteComponentBody(def.body, parseComponentProps(attrStr), inner);
    });
    if (!changed) break;
  }

  return expanded;
}
