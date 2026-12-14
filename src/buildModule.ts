import fs from 'node:fs';
import path from 'node:path';
import {
  compileClxToCss,
  escapeHtml,
  measureBytes,
  minifyCss,
  minifyHtml,
  minifyJs,
  sanitizeUrl,
} from './buildMinifier';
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
  files: BuildArtifactStat[];
  totalBytes: number;
  totalGzipBytes: number;
  error?: string;
}

function camelToKebab(k: string): string {
  return k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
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

function extractStates(source: string): Record<string, string> {
  const states: Record<string, string> = {};
  const re = /^\s*@state\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*(.+)$/gm;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source)) !== null) {
    states[m[1]] = m[2].trim();
  }
  return states;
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
    while ((km = keyRe.exec(m[1])) !== null) {
      keys.push(km[1]);
    }
    if (keys.length > 0) {
      handlers.push({ keys, body: m[2].trim() });
    }
  }
  return handlers;
}

function extractTopConstsAndLets(source: string): string[] {
  const ifaceIdx = source.search(/<interface\b/i);
  const header = ifaceIdx >= 0 ? source.slice(0, ifaceIdx) : source;
  const lines: string[] = [];
  let braceDepth = 0;
  for (const rawLine of header.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (braceDepth === 0) {
      const m = /^(const|let)\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*(.+)$/.exec(trimmed);
      if (m) {
        lines.push(`${m[1]} ${m[2]} = ${m[3].trim()};`);
      }
    }
    let inStr: string | null = null;
    for (let i = 0; i < rawLine.length; i += 1) {
      const ch = rawLine[i];
      if (inStr) {
        if (ch === '\\') {
          i += 1;
        } else if (ch === inStr) {
          inStr = null;
        }
        continue;
      }
      if (ch === '/' && rawLine[i + 1] === '/') break;
      if (ch === '"' || ch === "'" || ch === '`') {
        inStr = ch;
      } else if (ch === '{') {
        braceDepth += 1;
      } else if (ch === '}') {
        braceDepth = Math.max(0, braceDepth - 1);
      }
    }
  }
  return lines;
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

function parseStyleObject(rawObj: string): string {
  const decls: string[] = [];
  const pairRe = /([a-zA-Z_][a-zA-Z0-9_]*)\s*:\s*["']([^"']*)["']/g;
  let m: RegExpExecArray | null;
  while ((m = pairRe.exec(rawObj)) !== null) {
    decls.push(`${camelToKebab(m[1])}:${m[2]}`);
  }
  return decls.join(';');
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

function compileMarkupToHtml(source: string): { title: string; bodyHtml: string; clickHandlers: string[] } {
  const ifaceMatch = /<interface\b([^>]*)>([\s\S]*?)<\/interface>/i.exec(source);
  const titleMatch = ifaceMatch ? /title\s*=\s*["']([^"']+)["']/.exec(ifaceMatch[1]) : null;
  const title = titleMatch?.[1] ?? 'ARX App';
  let inner = ifaceMatch ? ifaceMatch[2] : '<div class="p-6"><h1>ARX Production Build</h1></div>';
  const clickHandlers: string[] = [];

  // Remove line comments inside markup
  inner = inner.replace(/^\s*\/\/.*$/gm, '');
  // Strip <Header ... /> self-closing custom tags into clean fallback header
  inner = inner.replace(/<([A-Z][a-zA-Z0-9]*)\b[^>]*\/>/g, '');
  // Convert <when condition={expr}>...</when> into reactive conditional wrapper
  inner = inner.replace(/<when\s+condition=\{([^}]+)\}>([\s\S]*?)<\/when>/gi, (_m, cond: string, body: string) => {
    return `<div data-arx-when="${escapeHtml(cond.trim())}" style="display:contents">${body}</div>`;
  });
  // Convert <each items={arr} as="item">...</each> into reactive template container
  inner = inner.replace(
    /<each\s+items=\{([^}]+)\}\s+as=["']([^"']+)["']\s*>([\s\S]*?)<\/each>/gi,
    (_m, itemsExpr: string, alias: string, body: string) => {
      return `<div data-arx-each="${escapeHtml(itemsExpr.trim())}" data-arx-as="${escapeHtml(alias)}" style="display:contents"><template>${body}</template></div>`;
    },
  );
  // Convert bind={varName} on inputs into data-arx-bind="varName"
  inner = inner.replace(/\bbind=\{([a-zA-Z_][a-zA-Z0-9_]*)\}/g, 'data-arx-bind="$1"');
  // Convert <box> -> <div>
  inner = inner.replace(/<(\/?)box\b/gi, '<$1div');
  // Convert onClick={() => { ... }} into data-arx-click="idx"
  inner = inner.replace(/onClick=\{\(\)\s*=>\s*\{([\s\S]*?)\}\}/g, (_m, body: string) => {
    const idx = clickHandlers.length;
    clickHandlers.push(`${body.trim()};__render();`);
    return `data-arx-click="${idx}"`;
  });
  inner = inner.replace(/onClick=\{\(\)\s*=>\s*([^}]+)\}/g, (_m, expr: string) => {
    const idx = clickHandlers.length;
    clickHandlers.push(`${expr.trim()};__render();`);
    return `data-arx-click="${idx}"`;
  });
  // Convert style={ ... } to style="..." (preserving {{expr}} in data-arx-style if dynamic)
  inner = replaceStyleAttrs(inner);
  // Convert clx/class/className="..." into inline style or merged class
  inner = inner.replace(/\b(?:clx|className|class)="([^"]*)"/g, (_m, cls: string) => {
    const css = compileClxToCss(cls);
    return css ? `style="${escapeHtml(css)}"` : '';
  });
  // Sanitize href attributes
  inner = inner.replace(/\bhref="([^"]*)"/g, (_m, url: string) => `href="${escapeHtml(sanitizeUrl(url))}"`);
  // Convert self-closing <div ... /> -> <div ...></div>
  inner = inner.replace(/<(div|span|section|header|footer|p|h[1-6]|button)\b([^>]*)\/>/gi, '<$1$2></$1>');
  // Wrap text interpolations {{expr}} into reactive spans (outside tag attributes)
  const bodyHtml = inner.replace(/(>)([^<]*\{\{[^}]+\}\}[^<]*)(<)/g, (_m, gt: string, txt: string, lt: string) => {
    const encoded = txt.replace(/\{\{([^}]+)\}\}/g, (_im, expr: string) => {
      return `<span data-arx-expr="${escapeHtml(expr.trim())}"></span>`;
    });
    return `${gt}${encoded}${lt}`;
  });

  return { title, bodyHtml, clickHandlers };
}

export function buildArxProduction(options: {
  projectDir?: string;
  outDir?: string;
}): BuildProjectResult {
  try {
    const projectDir = resolveSafeWorkspaceRoot(options.projectDir);
    const appPath = path.join(projectDir, 'app.arx');
    if (!fs.existsSync(appPath)) {
      return {
        ok: false,
        projectDir,
        outDir: '',
        files: [],
        totalBytes: 0,
        totalGzipBytes: 0,
        error: `No app.arx found in ${projectDir}`,
      };
    }

    const outRel = (options.outDir?.trim() || 'dist').replace(/\\/g, '/');
    const outDir = resolveSafeFileInProject(projectDir, outRel);
    fs.mkdirSync(outDir, { recursive: true });

    const source = fs.readFileSync(appPath, 'utf8');
    const tokensCss = extractTokensCss(projectDir, source);
    const baseCss = `${tokensCss}*,*::before,*::after{box-sizing:border-box}body{margin:0;font-family:Inter,system-ui,-apple-system,sans-serif;-webkit-font-smoothing:antialiased}button{border:none;font:inherit}a{text-decoration:none;color:inherit}`;
    const minCss = minifyCss(baseCss);

    const states = extractStates(source);
    const constLets = extractTopConstsAndLets(source);
    const timers = extractTimers(source);
    const keyHandlers = extractKeyHandlers(source);
    const fns = extractFunctions(source);
    const { title, bodyHtml, clickHandlers } = compileMarkupToHtml(source);

    const stateDecls = Object.entries(states)
      .map(([k, v]) => `let ${k} = ${v};`)
      .join('\n');
    const clickCases = clickHandlers.map((h, i) => `function __c${i}(){\n${h}\n}`).join('\n');
    const clickBind = `function __bindEvents(root){
  root.querySelectorAll("[data-arx-click]").forEach(function(el){
    if(el.__arxBound)return;
    el.__arxBound=true;
    var i=el.getAttribute("data-arx-click");
    el.addEventListener("click",function(){window["__c"+i]&&window["__c"+i]();});
  });
  root.querySelectorAll("[data-arx-bind]").forEach(function(el){
    if(el.__arxBound)return;
    el.__arxBound=true;
    var key=el.getAttribute("data-arx-bind");
    el.value=String(__evalExpr(key)||"");
    el.addEventListener("input",function(e){try{eval(key+"="+JSON.stringify(e.target.value));}catch(_e){}__render();});
  });
}`;
    const timerCode = timers
      .map((t) => `setInterval(function(){\n${t.body}\n__render();\n},${t.ms});`)
      .join('\n');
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
function std(){console.log.apply(console,arguments);}
${stateDecls}
${constLets.join('\n')}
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
}
${fns.join('\n')}
${clickCases}
${clickHandlers.map((_, i) => `window.__c${i}=__c${i};`).join('\n')}
${clickBind}
__bindEvents(document);
${keyCode}
${timerCode}
__render();
})();`;
    const minJs = minifyJs(rawJs);

    const rawHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <link rel="stylesheet" href="./styles.min.css" />
</head>
<body>
  <div id="arx-root">${bodyHtml}</div>
  <script defer src="./app.min.js"></script>
</body>
</html>`;
    const minHtml = minifyHtml(rawHtml);

    const outputs: Array<[string, string]> = [
      ['index.html', minHtml],
      ['styles.min.css', minCss],
      ['app.min.js', minJs],
    ];
    const files: BuildArtifactStat[] = [];
    let totalBytes = 0;
    let totalGzipBytes = 0;

    for (const [name, content] of outputs) {
      fs.writeFileSync(path.join(outDir, name), content, 'utf8');
      const m = measureBytes(content);
      files.push({ name, bytes: m.bytes, gzipBytes: m.gzipBytes });
      totalBytes += m.bytes;
      totalGzipBytes += m.gzipBytes;
    }

    return { ok: true, projectDir, outDir, files, totalBytes, totalGzipBytes };
  } catch (err) {
    return {
      ok: false,
      projectDir: '',
      outDir: '',
      files: [],
      totalBytes: 0,
      totalGzipBytes: 0,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
