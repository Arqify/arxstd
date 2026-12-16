import fs from 'node:fs';
import path from 'node:path';
import { bundleProjectAssets } from './buildAssets';
import { compileBraceInterfaces } from './buildBraceCompiler';
import {
  extractAndExpandComponents,
  extractMultilineStates,
  resolveProjectModuleGraph,
} from './buildModuleGraph';
import {
  compileClxToCss,
  escapeHtml,
  measureBytes,
  minifyCss,
  minifyHtml,
  minifyJs,
  sanitizeUrl,
} from './buildMinifier';
import { detectClientSecretLeaks, loadArxProjectEnv } from './envLoader';
import { loadInstalledPackageRuntimes } from './packageManager';
import { resolveSafeFileInProject, resolveSafeWorkspaceRoot } from './projectSecurity';

export interface BuildArtifactStat {
  name: string;
  bytes: number;
  gzipBytes: number;
}

export interface BuildProjectResult {
  ok: boolean;
  projectDir: string;
  outDir: string;
  routes: string[];
  files: BuildArtifactStat[];
  totalBytes: number;
  totalGzipBytes: number;
  error?: string;
}

interface ParsedInterfaceRoute {
  route: string;
  title: string;
  bodyHtml: string;
}

function camelToKebab(k: string): string {
  return k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
}

function extractInlineStyleBlocksCss(source: string): string {
  const chunks: string[] = [];
  const re = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source)) !== null) {
    const clean = m[1]
      .replace(/<\/style/gi, '')
      .replace(/@import\s+[^;]+;/gi, '')
      .replace(/expression\s*\([^)]*\)/gi, '')
      .replace(/url\(\s*['"]?\s*javascript:[^)]*\)/gi, 'none')
      .trim();
    if (clean) chunks.push(clean);
  }
  return chunks.join('\n');
}

function extractTokensCss(projectDir: string, source: string): string {
  const tokenSources = [source];
  const tokensFile = path.join(projectDir, 'tokens.arx');
  if (fs.existsSync(tokensFile)) tokenSources.push(fs.readFileSync(tokensFile, 'utf8'));
  const vars: string[] = [];
  for (const src of tokenSources) {
    const m = /@tokens\s*\{([\s\S]*?)\}/.exec(src);
    if (!m) continue;
    for (const entry of m[1].split(/[,\n]/)) {
      const kv = /^\s*([a-zA-Z0-9_-]+)\s*:\s*["']([^"']+)["']/.exec(entry);
      if (kv) vars.push(`--${kv[1]}:${kv[2]}`);
    }
  }
  return vars.length > 0 ? `:root{${vars.join(';')}}` : '';
}

function extractTimers(source: string): Array<{ ms: number; body: string }> {
  const timers: Array<{ ms: number; body: string }> = [];
  const re = /@every\(\s*(\d+)(ms|s)\s*(?:,\s*["'][^"']*["'])?\s*\)\s*\{([\s\S]*?)\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source)) !== null) {
    const val = Number(m[1]);
    const ms = m[2] === 's' ? val * 1000 : val;
    timers.push({ ms: Math.max(50, ms), body: m[3].trim() });
  }
  return timers;
}

function extractKeyHandlers(source: string): Array<{ keys: string[]; body: string }> {
  const handlers: Array<{ keys: string[]; body: string }> = [];
  const re = /@onKey\(\s*([^)]+)\s*\)\s*\{([\s\S]*?)\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source)) !== null) {
    const keys: string[] = [];
    const keyRe = /["']([^"']+)["']/g;
    let km: RegExpExecArray | null;
    while ((km = keyRe.exec(m[1])) !== null) keys.push(km[1]);
    if (keys.length > 0) handlers.push({ keys, body: m[2].trim() });
  }
  return handlers;
}

function extractTopConstsAndLets(source: string): string[] {
  const tagIfaceIdx = source.search(/<interface\b/i);
  const braceIfaceIdx = source.search(/(?:^|[\r\n])\s*interface\s+["']/);
  const candidates = [tagIfaceIdx, braceIfaceIdx].filter((i) => i >= 0);
  const ifaceIdx = candidates.length > 0 ? Math.min(...candidates) : -1;
  const header = ifaceIdx >= 0 ? source.slice(0, ifaceIdx) : source;
  const out: string[] = [];
  const rawLines = header.split(/\r?\n/);
  let braceDepth = 0;
  let capturing: string[] | null = null;
  let capDepth = 0;

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!capturing && braceDepth === 0) {
      const m = /^(const|let)\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*(.+)$/.exec(trimmed);
      if (m) {
        capturing = [trimmed];
        capDepth = 0;
      }
    } else if (capturing) {
      capturing.push(trimmed);
    }

    let inStr: string | null = null;
    for (let i = 0; i < rawLine.length; i += 1) {
      const ch = rawLine[i];
      if (inStr) {
        if (ch === '\\') i += 1;
        else if (ch === inStr) inStr = null;
        continue;
      }
      if (ch === '/' && rawLine[i + 1] === '/') break;
      if (ch === '"' || ch === "'" || ch === '`') inStr = ch;
      else if (ch === '{') {
        braceDepth += 1;
        if (capturing) capDepth += 1;
      } else if (ch === '}') {
        braceDepth = Math.max(0, braceDepth - 1);
        if (capturing) capDepth -= 1;
      } else if (capturing && (ch === '[' || ch === '(')) {
        capDepth += 1;
      } else if (capturing && (ch === ']' || ch === ')')) {
        capDepth -= 1;
      }
    }

    if (capturing && capDepth <= 0) {
      const joined = capturing.join(' ').replace(/;+\s*$/, '');
      out.push(`${joined};`);
      capturing = null;
      capDepth = 0;
    }
  }
  return out;
}

function extractFunctions(source: string): string[] {
  const fns: string[] = [];
  const re = /^\s*(async\s+)?fn\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(([^)]*)\)\s*\{([\s\S]*?)^\}/gm;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source)) !== null) {
    const asyncKw = m[1] ? 'async ' : '';
    fns.push(`${asyncKw}function ${m[2]}(${m[3]}){\n${m[4].trim()}\n__render();\n}`);
  }
  return fns;
}

const UNITLESS_CSS_PROPS = new Set([
  'opacity',
  'z-index',
  'font-weight',
  'line-height',
  'flex',
  'flex-grow',
  'flex-shrink',
  'order',
  'scale',
  'zoom',
  'aspect-ratio',
  'grid-column',
  'grid-row',
  'columns',
  'column-count',
  'orphans',
  'widows',
  'fill-opacity',
  'stroke-opacity',
]);

function parseStyleObject(rawObj: string): string {
  const decls: string[] = [];
  const pairRe = /([a-zA-Z_][a-zA-Z0-9_]*)\s*:\s*(?:["']([^"']*)["']|(-?\d+(?:\.\d+)?))/g;
  let m: RegExpExecArray | null;
  while ((m = pairRe.exec(rawObj)) !== null) {
    const cssProp = camelToKebab(m[1]);
    if (m[2] !== undefined) {
      decls.push(`${cssProp}:${m[2]}`);
    } else if (m[3] !== undefined) {
      const numStr = m[3];
      const val = numStr === '0' || UNITLESS_CSS_PROPS.has(cssProp) ? numStr : `${numStr}px`;
      decls.push(`${cssProp}:${val}`);
    }
  }
  return decls.join(';');
}

function mergeDuplicateStyleAttrs(html: string): string {
  return html.replace(/<([a-zA-Z0-9-]+)\b([^>]*)>/g, (full, tag: string, rawAttrs: string) => {
    const styleMatches = Array.from(rawAttrs.matchAll(/\bstyle="([^"]*)"/g));
    if (styleMatches.length <= 1) return full;
    const merged = styleMatches
      .map((sm) => sm[1].trim().replace(/;+$/, ''))
      .filter(Boolean)
      .join(';');
    let first = true;
    const nextAttrs = rawAttrs.replace(/\bstyle="([^"]*)"/g, () => {
      if (first) {
        first = false;
        return `style="${merged}"`;
      }
      return '';
    });
    return `<${tag}${nextAttrs}>`;
  });
}

function replaceStyleAttrs(input: string): string {
  let out = '';
  let i = 0;
  while (i < input.length) {
    if (input.startsWith('style={', i)) {
      let j = i + 7;
      let depth = 1;
      let inStr: string | null = null;
      while (j < input.length && depth > 0) {
        const ch = input[j];
        if (inStr) {
          if (ch === '\\') {
            j += 2;
            continue;
          }
          if (ch === inStr) inStr = null;
        } else {
          if (ch === '"' || ch === "'") inStr = ch;
          else if (ch === '{') depth += 1;
          else if (ch === '}') depth -= 1;
        }
        j += 1;
      }
      const rawObj = input.slice(i + 7, j - 1);
      const css = parseStyleObject(rawObj);
      out += css.includes('{{')
        ? `data-arx-style="${escapeHtml(css)}"`
        : `style="${escapeHtml(css)}"`;
      i = j;
      continue;
    }
    out += input[i];
    i += 1;
  }
  return out;
}

function replaceBalancedEventAttr(
  input: string,
  attrName: string,
  dataAttr: string,
  handlers: string[],
): string {
  const needle = `${attrName}={`;
  let out = '';
  let i = 0;
  while (i < input.length) {
    const idx = input.indexOf(needle, i);
    if (idx === -1) {
      out += input.slice(i);
      break;
    }
    const prevCh = idx > 0 ? input[idx - 1] : ' ';
    if (/[a-zA-Z0-9_-]/.test(prevCh)) {
      out += input.slice(i, idx + needle.length);
      i = idx + needle.length;
      continue;
    }
    out += input.slice(i, idx);
    let j = idx + needle.length;
    let depth = 1;
    let inStr: string | null = null;
    while (j < input.length && depth > 0) {
      const ch = input[j];
      if (inStr) {
        if (ch === '\\') {
          j += 2;
          continue;
        }
        if (ch === inStr) inStr = null;
      } else {
        if (ch === '"' || ch === "'" || ch === '`') inStr = ch;
        else if (ch === '{') depth += 1;
        else if (ch === '}') depth -= 1;
      }
      j += 1;
    }
    const rawExpr = input.slice(idx + needle.length, j - 1).trim();
    const arrowBlock = /^\(\s*[a-zA-Z0-9_,$\s]*\s*\)\s*=>\s*\{([\s\S]*)\}$/.exec(rawExpr);
    const arrowSingle = /^\(\s*[a-zA-Z0-9_,$\s]*\s*\)\s*=>\s*([\s\S]+)$/.exec(rawExpr);
    const body = arrowBlock ? arrowBlock[1].trim() : arrowSingle ? arrowSingle[1].trim() : rawExpr;
    const hIdx = handlers.length;
    handlers.push(`${body};__render();`);
    out += `${dataAttr}="${hIdx}"`;
    i = j;
  }
  return out;
}

function replaceDynamicTemplateAttrs(input: string): string {
  return input.replace(
    /\b(src|href|alt|title|placeholder|value|aria-label)="([^"]*\{\{[^}]+\}\}[^"]*)"/gi,
    (_m, attr: string, val: string) => {
      const lower = attr.toLowerCase();
      return `data-arx-attr-${lower}="${escapeHtml(val)}"`;
    },
  );
}

function compileFragmentHtml(rawInner: string, clickHandlers: string[]): string {
  let inner = rawInner;
  inner = inner.replace(/^\s*\/\/.*$/gm, '');
  const svgPlaceholders: string[] = [];
  // Handle ARX `<svg svgCode="<svg ...>...</svg>" style={...} />` before generic `<svg>...</svg>` matching
  inner = inner.replace(
    /<svg\b([^>]*?)\bsvgCode="((?:\\.|[^"])*)"([\s\S]*?)\/>/gi,
    (_m, beforeAttrs: string, rawEscapedSvg: string, afterAttrs: string) => {
      const unescapedSvg = rawEscapedSvg
        .replace(/\\"/g, '"')
        .replace(/\\n/g, ' ')
        .replace(/\\\\/g, '\\')
        .replace(/<script\b[\s\S]*?<\/script>/gi, '')
        .replace(/\bon[a-z]+\s*=\s*(?:"[^"]*"|'[^']*')/gi, '');
      const combinedAttrs = replaceStyleAttrs(`${beforeAttrs} ${afterAttrs}`);
      const styleMatch = /\bstyle="([^"]*)"/.exec(combinedAttrs);
      const clxMatch = /\b(?:clx|className|class)="([^"]*)"/.exec(combinedAttrs);
      const clsAttr = clxMatch?.[1]?.trim() ? ` class="${escapeHtml(clxMatch[1].trim())}"` : '';
      const styleParts = ['display:inline-flex', 'align-items:center', 'justify-content:center'];
      if (styleMatch?.[1]) styleParts.push(styleMatch[1]);
      const token = `__ARX_SVG_${svgPlaceholders.length}__`;
      svgPlaceholders.push(`<span${clsAttr} style="${escapeHtml(styleParts.join(';'))}">${unescapedSvg}</span>`);
      return token;
    },
  );
  inner = inner.replace(/<svg\b[\s\S]*?<\/svg>/gi, (svgBlock) => {
    const token = `__ARX_SVG_${svgPlaceholders.length}__`;
    svgPlaceholders.push(svgBlock);
    return token;
  });
  inner = inner.replace(/<when\s+condition=\{([^}]+)\}>([\s\S]*?)<\/when>/gi, (_m, cond: string, body: string) => {
    return `<div data-arx-when="${escapeHtml(cond.trim())}" style="display:contents">${body}</div>`;
  });
  inner = inner.replace(
    /<each\s+items=\{([^}]+)\}\s+as=["']([^"']+)["']\s*>([\s\S]*?)<\/each>/gi,
    (_m, itemsExpr: string, alias: string, body: string) => {
      return `<div data-arx-each="${escapeHtml(itemsExpr.trim())}" data-arx-as="${escapeHtml(alias)}" style="display:contents"><template>${body}</template></div>`;
    },
  );
  inner = inner.replace(/\bbind=\{([a-zA-Z_][a-zA-Z0-9_]*)\}/g, 'data-arx-bind="$1"');
  inner = inner.replace(/<(\/?)(?:box|rect|frame|group|shape|polygon|star|line)\b/gi, '<$1div');
  inner = inner.replace(/<(circle|ellipse)\b([^>]*?)(\/?)>/gi, (_m, _tag: string, attrs: string, selfClose: string) => {
    return `<div style="border-radius:50%"${attrs}${selfClose}>`;
  });
  inner = inner.replace(/<\/(?:circle|ellipse)>/gi, '</div>');
  inner = replaceBalancedEventAttr(inner, 'onClick', 'data-arx-click', clickHandlers);
  inner = replaceBalancedEventAttr(inner, 'onKeyEnter', 'data-arx-key-enter', clickHandlers);
  inner = replaceBalancedEventAttr(inner, 'onKeyEscape', 'data-arx-key-escape', clickHandlers);
  inner = replaceBalancedEventAttr(inner, 'onKeyDown', 'data-arx-keydown', clickHandlers);
  inner = replaceBalancedEventAttr(inner, 'onInput', 'data-arx-input', clickHandlers);
  inner = replaceBalancedEventAttr(inner, 'onChange', 'data-arx-change', clickHandlers);
  inner = replaceBalancedEventAttr(inner, 'onSubmit', 'data-arx-submit', clickHandlers);
  inner = replaceDynamicTemplateAttrs(inner);
  inner = replaceStyleAttrs(inner);
  inner = inner.replace(/\bfill="([^"]*)"/g, (_m, color: string) => {
    const trimmed = color.trim();
    return trimmed ? `style="background-color:${escapeHtml(trimmed)}"` : '';
  });
  inner = inner.replace(/\b(?:clx|className|class)="([^"]*)"/g, (_m, cls: string) => {
    const trimmed = cls.trim();
    const css = compileClxToCss(trimmed);
    const clsAttr = trimmed ? `class="${escapeHtml(trimmed)}"` : '';
    const styleAttr = css ? `style="${escapeHtml(css)}"` : '';
    return [clsAttr, styleAttr].filter(Boolean).join(' ');
  });
  inner = mergeDuplicateStyleAttrs(inner);
  inner = inner.replace(/\bhref="([^"]*)"/g, (_m, url: string) => `href="${escapeHtml(sanitizeUrl(url))}"`);
  inner = inner.replace(/<(div|span|section|header|footer|p|h[1-6]|button)\b([^>]*)\/>/gi, '<$1$2></$1>');
  inner = inner.replace(/(>)([^<]*\{\{[^}]+\}\}[^<]*)(<)/g, (_m, gt: string, txt: string, lt: string) => {
    const encoded = txt.replace(/\{\{([^}]+)\}\}/g, (_im, expr: string) => {
      return `<span data-arx-expr="${escapeHtml(expr.trim())}"></span>`;
    });
    return `${gt}${encoded}${lt}`;
  });
  for (let i = 0; i < svgPlaceholders.length; i += 1) {
    inner = inner.replace(`__ARX_SVG_${i}__`, () => svgPlaceholders[i]);
  }
  return inner;
}

function compileAllInterfaces(source: string): {
  routes: ParsedInterfaceRoute[];
  clickHandlers: string[];
  scopedCss: string;
} {
  const clickHandlers: string[] = [];
  const routes: ParsedInterfaceRoute[] = [];
  let scopedCss = '';
  const ifaceRe = /<interface\b([^>]*)>([\s\S]*?)<\/interface>/gi;
  let m: RegExpExecArray | null;
  while ((m = ifaceRe.exec(source)) !== null) {
    const attrs = m[1];
    const routeMatch = /route\s*=\s*["']([^"']+)["']/.exec(attrs);
    const titleMatch = /title\s*=\s*["']([^"']+)["']/.exec(attrs);
    const route = routeMatch?.[1]?.trim() || '/';
    const title = titleMatch?.[1]?.trim() || 'ARX App';
    const ifaceStyleParts: string[] = ['position:relative', 'width:100%', 'min-height:100vh'];
    const styleReplaced = replaceStyleAttrs(attrs);
    const inlineStyleMatch = /\bstyle="([^"]*)"/.exec(styleReplaced);
    if (inlineStyleMatch?.[1]) {
      const cleanedRootStyle = inlineStyleMatch[1]
        .split(';')
        .map((d) => d.trim())
        .filter((d) => d && !/^width\s*:\s*\d+(?:\.\d+)?px$/i.test(d))
        .join(';');
      if (cleanedRootStyle) ifaceStyleParts.push(cleanedRootStyle);
    }
    const clxMatch = /\b(?:clx|className|class)="([^"]*)"/.exec(attrs);
    const rootClassAttr = clxMatch?.[1]?.trim() ? ` class="${escapeHtml(clxMatch[1].trim())}"` : '';
    if (clxMatch?.[1]) {
      const clxCss = compileClxToCss(clxMatch[1]);
      if (clxCss) ifaceStyleParts.push(clxCss);
    }
    const innerHtml = compileFragmentHtml(m[2], clickHandlers);
    const bodyHtml = `<div${rootClassAttr} style="${escapeHtml(ifaceStyleParts.join(';'))}">${innerHtml}</div>`;
    routes.push({ route, title, bodyHtml });
  }
  if (routes.length === 0) {
    const brace = compileBraceInterfaces(source);
    if (brace.routes.length > 0) {
      routes.push(...brace.routes);
      clickHandlers.push(...brace.clickHandlers);
      scopedCss = brace.scopedCss;
    }
  }
  if (routes.length === 0) {
    routes.push({
      route: '/',
      title: 'ARX App',
      bodyHtml: '<div style="padding:24px"><h1>ARX Production Build</h1></div>',
    });
  }
  return { routes, clickHandlers, scopedCss };
}

function renderHtmlDocument(options: {
  title: string;
  routes: ParsedInterfaceRoute[];
  activeRoute: string;
  assetPrefix: string;
  devMode: boolean;
}): string {
  const sections = options.routes
    .map((r) => {
      const visible = r.route === options.activeRoute ? 'block' : 'none';
      return `<section data-arx-route="${escapeHtml(r.route)}" data-arx-title="${escapeHtml(r.title)}" style="display:${visible}">${r.bodyHtml}</section>`;
    })
    .join('');
  const hmrScript = options.devMode
    ? `<script>(function(){var es=new EventSource("/__arx_hmr");es.onmessage=function(e){if(e.data==="reload")location.reload();};})();</script>`
    : '';
  return minifyHtml(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(options.title)}</title>
  <link rel="stylesheet" href="${options.assetPrefix}styles.min.css" />
</head>
<body>
  <div id="arx-root">${sections}</div>
  <script defer src="${options.assetPrefix}app.min.js"></script>${hmrScript}
</body>
</html>`);
}

export function buildArxProduction(options: {
  projectDir?: string;
  outDir?: string;
  devMode?: boolean;
}): BuildProjectResult {
  try {
    const projectDir = resolveSafeWorkspaceRoot(options.projectDir);
    const appPath = path.join(projectDir, 'app.arx');
    if (!fs.existsSync(appPath)) {
      return {
        ok: false,
        projectDir,
        outDir: '',
        routes: [],
        files: [],
        totalBytes: 0,
        totalGzipBytes: 0,
        error: `No app.arx found in ${projectDir}`,
      };
    }

    const outRel = (options.outDir?.trim() || 'dist').replace(/\\/g, '/');
    const outDir = resolveSafeFileInProject(projectDir, outRel);
    fs.mkdirSync(outDir, { recursive: true });

    const graph = resolveProjectModuleGraph(projectDir, 'app.arx');
    if (graph.errors.length > 0) {
      const summary = graph.errors
        .map((e) => `${e.file}:${e.line} [${e.code}] ${e.message}`)
        .join('\n');
      return {
        ok: false,
        projectDir,
        outDir,
        routes: [],
        files: [],
        totalBytes: 0,
        totalGzipBytes: 0,
        error: summary,
      };
    }

    const source = extractAndExpandComponents(graph.combinedSource);
    const loadedEnv = loadArxProjectEnv(projectDir);
    const secretLeaks = detectClientSecretLeaks(source, loadedEnv.privateEnv);
    if (secretLeaks.length > 0) {
      return {
        ok: false,
        projectDir,
        outDir,
        routes: [],
        files: [],
        totalBytes: 0,
        totalGzipBytes: 0,
        error: `Security Guard: Private env variable(s) [${secretLeaks.join(', ')}] cannot be used in client UI. Prefix public variables with ARX_PUBLIC_.`,
      };
    }

    const tokensCss = extractTokensCss(projectDir, source);
    const states = extractMultilineStates(source);
    const constLets = extractTopConstsAndLets(source);
    const timers = extractTimers(source);
    const keyHandlers = extractKeyHandlers(source);
    const fns = extractFunctions(source);
    const pkgRuntime = loadInstalledPackageRuntimes(projectDir, source);
    const { routes, clickHandlers, scopedCss } = compileAllInterfaces(source);

    const inlineStyleCss = [graph.importedCss, extractInlineStyleBlocksCss(source)].filter(Boolean).join('\n');
    const baseCss = `${tokensCss}*,*::before,*::after{box-sizing:border-box}body{margin:0;font-family:Inter,system-ui,-apple-system,sans-serif;-webkit-font-smoothing:antialiased}button{border:none;font:inherit}a{text-decoration:none;color:inherit}${inlineStyleCss ? `\n${inlineStyleCss}` : ''}${scopedCss ? `\n${scopedCss}` : ''}`;
    const minCss = minifyCss(baseCss);

    const stateDecls = Object.entries(states).map(([k, v]) => `let ${k} = ${v};`).join('\n');
    const clickCases = clickHandlers.map((h, i) => `function __c${i}(event){\n${h}\n}`).join('\n');
    const clickBind = `function __bindEvents(root){
  root.querySelectorAll("[data-arx-click]").forEach(function(el){
    if(el.__arxClickBound)return;
    el.__arxClickBound=true;
    var i=el.getAttribute("data-arx-click");
    el.addEventListener("click",function(e){window["__c"+i]&&window["__c"+i](e);});
  });
  root.querySelectorAll("[data-arx-key-enter]").forEach(function(el){
    if(el.__arxKeyEnterBound)return;
    el.__arxKeyEnterBound=true;
    var i=el.getAttribute("data-arx-key-enter");
    el.addEventListener("keydown",function(e){if(e.key==="Enter"){e.preventDefault();window["__c"+i]&&window["__c"+i](e);}});
  });
  root.querySelectorAll("[data-arx-key-escape]").forEach(function(el){
    if(el.__arxKeyEscapeBound)return;
    el.__arxKeyEscapeBound=true;
    var i=el.getAttribute("data-arx-key-escape");
    el.addEventListener("keydown",function(e){if(e.key==="Escape"){e.preventDefault();window["__c"+i]&&window["__c"+i](e);}});
  });
  root.querySelectorAll("[data-arx-keydown]").forEach(function(el){
    if(el.__arxKeyDownBound)return;
    el.__arxKeyDownBound=true;
    var i=el.getAttribute("data-arx-keydown");
    el.addEventListener("keydown",function(e){window["__c"+i]&&window["__c"+i](e);});
  });
  root.querySelectorAll("[data-arx-input]").forEach(function(el){
    if(el.__arxInputBound)return;
    el.__arxInputBound=true;
    var i=el.getAttribute("data-arx-input");
    el.addEventListener("input",function(e){window["__c"+i]&&window["__c"+i](e);});
  });
  root.querySelectorAll("[data-arx-change]").forEach(function(el){
    if(el.__arxChangeBound)return;
    el.__arxChangeBound=true;
    var i=el.getAttribute("data-arx-change");
    el.addEventListener("change",function(e){window["__c"+i]&&window["__c"+i](e);});
  });
  root.querySelectorAll("[data-arx-submit]").forEach(function(el){
    if(el.__arxSubmitBound)return;
    el.__arxSubmitBound=true;
    var i=el.getAttribute("data-arx-submit");
    el.addEventListener("submit",function(e){e.preventDefault();window["__c"+i]&&window["__c"+i](e);});
  });
  root.querySelectorAll("[data-arx-bind]").forEach(function(el){
    if(el.__arxBindBound)return;
    el.__arxBindBound=true;
    var key=el.getAttribute("data-arx-bind");
    el.value=String(__evalExpr(key)||"");
    el.addEventListener("input",function(e){try{eval(key+"="+JSON.stringify(e.target.value));}catch(_e){}__render();});
  });
  root.querySelectorAll("a[href]").forEach(function(el){
    if(el.__arxLinkBound)return;
    var href=el.getAttribute("href")||"";
    if(href.indexOf("/")===0&&href.indexOf("//")!==0){
      el.__arxLinkBound=true;
      el.addEventListener("click",function(e){e.preventDefault();navigate(href);});
    }
  });
}`;
    const routerCode = `var currentRoute=window.location.pathname||"/";
var routeParams={};
function __matchRoute(pattern,actual){
  var pSeg=pattern.replace(/^\\/|\\/$/g,"").split("/").filter(Boolean);
  var aSeg=actual.replace(/^\\/|\\/$/g,"").split("/").filter(Boolean);
  if(pSeg.length!==aSeg.length)return null;
  var params={};
  for(var i=0;i<pSeg.length;i++){
    if(pSeg[i].indexOf(":")==0)params[pSeg[i].slice(1)]=decodeURIComponent(aSeg[i]);
    else if(pSeg[i]!==aSeg[i])return null;
  }
  return params;
}
function __syncRoute(){
  var pathNow=(window.location.protocol==="file:")?(window.location.hash.replace(/^#/,"")||"/"):(window.location.pathname||"/");
  currentRoute=pathNow;
  var sections=document.querySelectorAll("[data-arx-route]");
  var matched=null;
  routeParams={};
  sections.forEach(function(sec){
    var pat=sec.getAttribute("data-arx-route")||"/";
    var m=__matchRoute(pat,pathNow);
    if(m&&!matched){matched=sec;routeParams=m;}
  });
  if(!matched&&sections.length>0)matched=sections[0];
  sections.forEach(function(sec){
    var show=sec===matched;
    sec.style.display=show?"block":"none";
    if(show){
      var t=sec.getAttribute("data-arx-title");
      if(t)document.title=t;
    }
  });
}
function navigate(to){
  var target=String(to||"/");
  if(window.location.protocol==="file:"){window.location.hash="#"+target;} else if(window.history&&window.history.pushState){window.history.pushState({},"",target);}
  __syncRoute();
  __render();
}
window.addEventListener("popstate",function(){__syncRoute();__render();});
window.addEventListener("hashchange",function(){__syncRoute();__render();});`;

    const timerCode = timers.map((t) => `setInterval(function(){\n${t.body}\n__render();\n},${t.ms});`).join('\n');
    const keyCode = keyHandlers.length > 0
      ? `window.addEventListener("keydown",function(e){
  var tag=e.target&&e.target.tagName?e.target.tagName.toUpperCase():"";
  if(tag==="INPUT"||tag==="TEXTAREA"||tag==="SELECT")return;
  var k=e.key;
${keyHandlers
  .map((h) => {
    const cond = h.keys.map((key) => `k===${JSON.stringify(key)}`).join('||');
    return `  if(${cond}){e.preventDefault();${h.body};__render();return;}`;
  })
  .join('\n')}
});`
      : '';

    const rawJs = `(function(){
const __ENV=${JSON.stringify(loadedEnv.publicEnv)};
function env(k){return Object.prototype.hasOwnProperty.call(__ENV,k)?__ENV[k]:"";}
function std(){console.log.apply(console,arguments);}
${pkgRuntime.runtimeBundleJs}
${stateDecls}
${constLets.join('\n')}
${routerCode}
function __evalExpr(expr){try{return eval(expr);}catch(e){return "";}}
function __render(){
  document.querySelectorAll("[data-arx-when]").forEach(function(el){
    var ok=Boolean(__evalExpr(el.getAttribute("data-arx-when")));
    el.style.display=ok?"contents":"none";
  });
  document.querySelectorAll("[data-arx-each]").forEach(function(el){
    var tpl=el.querySelector("template");
    if(!tpl)return;
    var list=__evalExpr(el.getAttribute("data-arx-each"));
    var alias=el.getAttribute("data-arx-as")||"item";
    while(el.lastChild&&el.lastChild!==tpl)el.removeChild(el.lastChild);
    if(Array.isArray(list)){
      list.forEach(function(row){
        var raw=tpl.innerHTML.replace(/\\{\\{([^}]+)\\}\\}/g,function(_,ex){
          var clean=ex.trim();
          if(clean===alias)return String(row);
          if(clean.indexOf(alias+".")===0&&row&&typeof row==="object"){
            var v=row[clean.slice(alias.length+1)];
            return v===null||v===undefined?"":String(v);
          }
          return String(__evalExpr(clean));
        });
        var wrap=document.createElement("div");
        wrap.style.display="contents";
        wrap.innerHTML=raw;
        wrap.querySelectorAll("[data-arx-expr]").forEach(function(node){
          var ex=(node.getAttribute("data-arx-expr")||"").trim();
          if(ex===alias){node.textContent=String(row);node.removeAttribute("data-arx-expr");} else if(ex.indexOf(alias+".")===0&&row&&typeof row==="object"){
            var v=row[ex.slice(alias.length+1)];
            node.textContent=(v===null||v===undefined)?"":String(v);
            node.removeAttribute("data-arx-expr");
          }
        });
        el.appendChild(wrap);
      });
    }
    __bindEvents(el);
  });
  document.querySelectorAll("[data-arx-expr]").forEach(function(el){
    var v=__evalExpr(el.getAttribute("data-arx-expr"));
    el.textContent=(v===null||v===undefined)?"":String(v);
  });
  document.querySelectorAll("[data-arx-style]").forEach(function(el){
    var tpl=el.getAttribute("data-arx-style")||"";
    var resolved=tpl.replace(/\\{\\{([^}]+)\\}\\}/g,function(_,ex){return String(__evalExpr(ex));});
    el.setAttribute("style",resolved);
  });
  var __dynAttrs=["src","href","alt","title","placeholder","value","aria-label"];
  __dynAttrs.forEach(function(attr){
    document.querySelectorAll("[data-arx-attr-"+attr+"]").forEach(function(el){
      var tpl=el.getAttribute("data-arx-attr-"+attr)||"";
      var val=tpl.replace(/\\{\\{([^}]+)\\}\\}/g,function(_,ex){var r=__evalExpr(ex);return r===null||r===undefined?"":String(r);});
      if((attr==="src"||attr==="href")&&/^\\s*(?:javascript|vbscript):/i.test(val))return;
      if(attr==="value"&&"value" in el){if(document.activeElement!==el)el.value=val;}else{el.setAttribute(attr,val);}
    });
  });
  document.querySelectorAll("[data-arx-bind]").forEach(function(el){
    if(document.activeElement===el)return;
    var k=el.getAttribute("data-arx-bind");
    var v=__evalExpr(k);
    el.value=(v===null||v===undefined)?"":String(v);
  });
  if(typeof std_icon!=="undefined"&&std_icon.hydrate)std_icon.hydrate();
  if(typeof std_lucide!=="undefined"&&std_lucide.hydrate)std_lucide.hydrate();
  if(typeof std_material_icons!=="undefined"&&std_material_icons.hydrate)std_material_icons.hydrate();
}
${fns.join('\n')}
${clickCases}
${clickHandlers.map((_, i) => `window.__c${i}=__c${i};`).join('\n')}
${clickBind}
__bindEvents(document);
${keyCode}
${timerCode}
__syncRoute();
__render();
})();`;
    const minJs = minifyJs(rawJs);

    const homeRoute = routes[0];
    const rootHtml = renderHtmlDocument({
      title: homeRoute.title,
      routes,
      activeRoute: homeRoute.route,
      assetPrefix: './',
      devMode: Boolean(options.devMode),
    });

    const outputs: Array<[string, string]> = [
      ['index.html', rootHtml],
      ['styles.min.css', minCss],
      ['app.min.js', minJs],
    ];

    if (routes.length > 1) {
      outputs.push(['_redirects', '/* /index.html 200\n']);
      for (const r of routes) {
        if (r.route === '/' || r.route.includes(':')) continue;
        const cleanSeg = r.route.replace(/^\/+|\/+$/g, '');
        if (!cleanSeg || cleanSeg.includes('..')) continue;
        const depth = cleanSeg.split('/').length;
        const prefix = '../'.repeat(depth);
        const pageHtml = renderHtmlDocument({
          title: r.title,
          routes,
          activeRoute: r.route,
          assetPrefix: prefix,
          devMode: Boolean(options.devMode),
        });
        outputs.push([`${cleanSeg}/index.html`, pageHtml]);
      }
    }

    const files: BuildArtifactStat[] = [];
    for (const [name, content] of outputs) {
      const fullOut = path.join(outDir, name);
      fs.mkdirSync(path.dirname(fullOut), { recursive: true });
      fs.writeFileSync(fullOut, content, 'utf8');
      const { bytes, gzipBytes } = measureBytes(content);
      files.push({ name, bytes, gzipBytes });
    }

    const copiedAssets = bundleProjectAssets(projectDir, outDir);
    files.push(...copiedAssets);

    const totalBytes = files.reduce((a, f) => a + f.bytes, 0);
    const totalGzipBytes = files.reduce((a, f) => a + f.gzipBytes, 0);
    return {
      ok: true,
      projectDir,
      outDir,
      routes: routes.map((r) => r.route),
      files,
      totalBytes,
      totalGzipBytes,
    };
  } catch (err) {
    return {
      ok: false,
      projectDir: '',
      outDir: '',
      routes: [],
      files: [],
      totalBytes: 0,
      totalGzipBytes: 0,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
