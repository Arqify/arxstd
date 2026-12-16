import { compileClxToCss, escapeHtml, sanitizeUrl } from './buildMinifier';

export interface BraceCompiledRoute {
  route: string;
  title: string;
  bodyHtml: string;
}

export interface BraceCompileResult {
  routes: BraceCompiledRoute[];
  clickHandlers: string[];
  scopedCss: string;
}

const UNITLESS_PROPS = new Set([
  'opacity', 'z-index', 'font-weight', 'line-height', 'flex', 'flex-grow',
  'flex-shrink', 'order', 'scale', 'zoom', 'aspect-ratio', 'grid-column',
  'grid-row', 'columns', 'column-count', 'orphans', 'widows',
  'fill-opacity', 'stroke-opacity',
]);

const TAG_MAP: Record<string, string> = {
  box: 'div', frame: 'div', stack: 'div', row: 'div', col: 'div',
  group: 'div', card: 'div', container: 'div', wrapper: 'div',
  text: 'span',
};

const VOID_TAGS = new Set(['img', 'input', 'br', 'hr', 'meta', 'link']);

function camelToKebab(k: string): string {
  return k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
}

class BraceScanner {
  private readonly src: string;
  public pos = 0;

  constructor(src: string) {
    this.src = src;
  }

  public eof(): boolean {
    return this.pos >= this.src.length;
  }

  public peek(offset = 0): string {
    return this.src[this.pos + offset] ?? '';
  }

  public skipWsAndComments(): void {
    while (this.pos < this.src.length) {
      const ch = this.src[this.pos];
      if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') {
        this.pos += 1;
        continue;
      }
      if (ch === '/' && this.src[this.pos + 1] === '/') {
        this.pos += 2;
        while (this.pos < this.src.length && this.src[this.pos] !== '\n') this.pos += 1;
        continue;
      }
      if (ch === '/' && this.src[this.pos + 1] === '*') {
        this.pos += 2;
        while (this.pos < this.src.length && !(this.src[this.pos] === '*' && this.src[this.pos + 1] === '/')) {
          this.pos += 1;
        }
        this.pos += 2;
        continue;
      }
      break;
    }
  }

  public readString(): string | null {
    this.skipWsAndComments();
    const quote = this.src[this.pos];
    if (quote !== '"' && quote !== "'" && quote !== '`') return null;
    this.pos += 1;
    let out = '';
    while (this.pos < this.src.length) {
      const ch = this.src[this.pos];
      if (ch === '\\' && this.pos + 1 < this.src.length) {
        const next = this.src[this.pos + 1];
        if (next === 'n') out += '\n';
        else if (next === 't') out += '\t';
        else out += next;
        this.pos += 2;
        continue;
      }
      if (ch === quote) {
        this.pos += 1;
        return out;
      }
      out += ch;
      this.pos += 1;
    }
    return out;
  }

  public readIdent(): string {
    this.skipWsAndComments();
    const start = this.pos;
    if (this.src[this.pos] === '@') this.pos += 1;
    while (this.pos < this.src.length && /[a-zA-Z0-9_-]/.test(this.src[this.pos])) {
      this.pos += 1;
    }
    return this.src.slice(start, this.pos);
  }

  public readBalanced(openCh: string, closeCh: string): string {
    this.skipWsAndComments();
    if (this.src[this.pos] !== openCh) return '';
    this.pos += 1;
    const start = this.pos;
    let depth = 1;
    let quote: string | null = null;
    while (this.pos < this.src.length && depth > 0) {
      const ch = this.src[this.pos];
      if (quote) {
        if (ch === '\\') {
          this.pos += 2;
          continue;
        }
        if (ch === quote) quote = null;
        this.pos += 1;
        continue;
      }
      if (ch === '/' && this.src[this.pos + 1] === '/') {
        while (this.pos < this.src.length && this.src[this.pos] !== '\n') this.pos += 1;
        continue;
      }
      if (ch === '/' && this.src[this.pos + 1] === '*') {
        this.pos += 2;
        while (this.pos < this.src.length && !(this.src[this.pos] === '*' && this.src[this.pos + 1] === '/')) {
          this.pos += 1;
        }
        this.pos += 2;
        continue;
      }
      if (ch === '"' || ch === "'" || ch === '`') {
        quote = ch;
      } else if (ch === openCh) {
        depth += 1;
      } else if (ch === closeCh) {
        depth -= 1;
        if (depth === 0) {
          const inner = this.src.slice(start, this.pos);
          this.pos += 1;
          return inner;
        }
      }
      this.pos += 1;
    }
    return this.src.slice(start, this.pos);
  }

  public readExprUntilCommaOrClose(): string {
    this.skipWsAndComments();
    const start = this.pos;
    let paren = 0;
    let brace = 0;
    let bracket = 0;
    let quote: string | null = null;
    while (this.pos < this.src.length) {
      const ch = this.src[this.pos];
      if (quote) {
        if (ch === '\\') {
          this.pos += 2;
          continue;
        }
        if (ch === quote) quote = null;
        this.pos += 1;
        continue;
      }
      if (ch === '"' || ch === "'" || ch === '`') {
        quote = ch;
      } else if (ch === '(') paren += 1;
      else if (ch === ')') {
        if (paren === 0 && brace === 0 && bracket === 0) break;
        paren -= 1;
      } else if (ch === '{') brace += 1;
      else if (ch === '}') {
        if (paren === 0 && brace === 0 && bracket === 0) break;
        brace -= 1;
      } else if (ch === '[') bracket += 1;
      else if (ch === ']') bracket -= 1;
      else if (ch === ',' && paren === 0 && brace === 0 && bracket === 0) break;
      this.pos += 1;
    }
    return this.src.slice(start, this.pos).trim();
  }
}

function parseStyleObjectToCss(body: string): string {
  const decls: string[] = [];
  const sc = new BraceScanner(body);
  while (!sc.eof()) {
    sc.skipWsAndComments();
    if (sc.eof()) break;
    if (sc.peek() === ',' || sc.peek() === ';') {
      sc.pos += 1;
      continue;
    }
    const rawKey = sc.peek() === '"' || sc.peek() === "'" ? sc.readString() ?? '' : sc.readIdent();
    if (!rawKey) {
      sc.pos += 1;
      continue;
    }
    sc.skipWsAndComments();
    if (sc.peek() !== ':') {
      sc.readExprUntilCommaOrClose();
      continue;
    }
    sc.pos += 1;
    sc.skipWsAndComments();
    let val = '';
    if (sc.peek() === '"' || sc.peek() === "'" || sc.peek() === '`') {
      val = sc.readString() ?? '';
    } else {
      val = sc.readExprUntilCommaOrClose();
    }
    const prop = rawKey.startsWith('--') ? rawKey : camelToKebab(rawKey);
    const trimmedVal = val.trim();
    if (!trimmedVal) continue;
    const isNumeric = /^-?\d+(?:\.\d+)?$/.test(trimmedVal);
    const cssVal = isNumeric && !UNITLESS_PROPS.has(prop) && trimmedVal !== '0'
      ? `${trimmedVal}px`
      : trimmedVal;
    decls.push(`${prop}:${cssVal}`);
  }
  return decls.join(';');
}

function encodeTextWithExpressions(text: string): string {
  if (!text.includes('{{')) return escapeHtml(text);
  let out = '';
  let last = 0;
  const re = /\{\{([^}]+)\}\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) out += escapeHtml(text.slice(last, m.index));
    out += `<span data-arx-expr="${escapeHtml(m[1].trim())}"></span>`;
    last = m.index + m[0].length;
  }
  if (last < text.length) out += escapeHtml(text.slice(last));
  return out;
}

interface CompileCtx {
  clickHandlers: string[];
  scopedCssRules: string[];
  nextElId: number;
}

interface ParsedArgs {
  textParts: string[];
  styleCss: string;
  hoverCss: string;
  tabletCss: string;
  mobileCss: string;
  attrs: string[];
}

function parseElementArgs(rawArgs: string, ctx: CompileCtx): ParsedArgs {
  const res: ParsedArgs = {
    textParts: [],
    styleCss: '',
    hoverCss: '',
    tabletCss: '',
    mobileCss: '',
    attrs: [],
  };
  const sc = new BraceScanner(rawArgs);
  const styleChunks: string[] = [];

  while (!sc.eof()) {
    sc.skipWsAndComments();
    if (sc.eof()) break;
    if (sc.peek() === ',') {
      sc.pos += 1;
      continue;
    }
    if (sc.peek() === '"' || sc.peek() === "'" || sc.peek() === '`') {
      const str = sc.readString();
      if (str !== null) res.textParts.push(str);
      continue;
    }

    const name = sc.readIdent();
    if (!name) {
      sc.pos += 1;
      continue;
    }
    sc.skipWsAndComments();

    // `onClick => expr`
    if (sc.peek() === '=' && sc.peek(1) === '>') {
      sc.pos += 2;
      const expr = sc.readExprUntilCommaOrClose();
      if (name === 'onClick' && expr) {
        const idx = ctx.clickHandlers.length;
        ctx.clickHandlers.push(expr);
        res.attrs.push(`data-arx-click="${idx}"`);
      }
      continue;
    }

    // `prop = val` or `prop={...}`
    if (sc.peek() === '=') {
      sc.pos += 1;
      sc.skipWsAndComments();
      if (sc.peek() === '{') {
        const block = sc.readBalanced('{', '}');
        if (name === 'style') {
          const css = parseStyleObjectToCss(block);
          if (css) styleChunks.push(css);
        } else if (name === 'hover') {
          res.hoverCss = parseStyleObjectToCss(block);
        } else if (name === '@tablet') {
          res.tabletCss = parseStyleObjectToCss(block);
        } else if (name === '@mobile') {
          res.mobileCss = parseStyleObjectToCss(block);
        } else if (name === 'onClick') {
          const idx = ctx.clickHandlers.length;
          ctx.clickHandlers.push(block.trim());
          res.attrs.push(`data-arx-click="${idx}"`);
        }
      } else if (sc.peek() === '"' || sc.peek() === "'" || sc.peek() === '`') {
        const val = sc.readString() ?? '';
        if (name === 'clx' || name === 'className' || name === 'class') {
          const clxCss = compileClxToCss(val);
          if (clxCss) styleChunks.push(clxCss);
          res.attrs.push(`class="${escapeHtml(val)}"`);
        } else if (name === 'fill') {
          styleChunks.push(`background-color:${val}`);
        } else if (name === 'href') {
          res.attrs.push(`href="${escapeHtml(sanitizeUrl(val))}"`);
        } else if (name === 'bind') {
          res.attrs.push(`data-arx-bind="${escapeHtml(val)}"`);
        } else if (name === 'onClick') {
          const idx = ctx.clickHandlers.length;
          ctx.clickHandlers.push(val.trim());
          res.attrs.push(`data-arx-click="${idx}"`);
        } else if (name === 'src' || name === 'alt' || name === 'type' || name === 'placeholder' || name === 'id' || name === 'name' || name === 'value' || name === 'target' || name === 'rel') {
          res.attrs.push(`${name}="${escapeHtml(val)}"`);
        }
      } else {
        const expr = sc.readExprUntilCommaOrClose();
        if (name === 'onClick' && expr) {
          const idx = ctx.clickHandlers.length;
          ctx.clickHandlers.push(expr);
          res.attrs.push(`data-arx-click="${idx}"`);
        } else if (name === 'bind' && expr) {
          res.attrs.push(`data-arx-bind="${escapeHtml(expr)}"`);
        }
      }
      continue;
    }

    // Bare boolean attribute (e.g. `disabled`)
    if (name === 'disabled' || name === 'checked' || name === 'readonly' || name === 'required') {
      res.attrs.push(name);
    }
  }

  res.styleCss = styleChunks.filter(Boolean).join(';');
  return res;
}

function withImportant(css: string): string {
  return css
    .split(';')
    .map((d) => d.trim())
    .filter(Boolean)
    .map((d) => (d.includes('!important') ? d : `${d} !important`))
    .join(';');
}

function compileBraceBlock(blockSrc: string, ctx: CompileCtx, depth: number): string {
  if (depth > 80) return '';
  const sc = new BraceScanner(blockSrc);
  const parts: string[] = [];

  while (!sc.eof()) {
    sc.skipWsAndComments();
    if (sc.eof()) break;

    if (sc.peek() === '"' || sc.peek() === "'" || sc.peek() === '`') {
      const txt = sc.readString();
      if (txt !== null) parts.push(encodeTextWithExpressions(txt));
      continue;
    }

    const tagName = sc.readIdent();
    if (!tagName) {
      sc.pos += 1;
      continue;
    }

    sc.skipWsAndComments();
    const rawArgs = sc.peek() === '(' ? sc.readBalanced('(', ')') : '';
    sc.skipWsAndComments();
    const rawBody = sc.peek() === '{' ? sc.readBalanced('{', '}') : '';

    if (tagName === 'when') {
      const cond = rawArgs.trim();
      const childrenHtml = rawBody ? compileBraceBlock(rawBody, ctx, depth + 1) : '';
      parts.push(`<div data-arx-when="${escapeHtml(cond)}" style="display:contents">${childrenHtml}</div>`);
      continue;
    }

    if (tagName === 'each') {
      const asMatch = /^(.+?)\s+as\s+([a-zA-Z_][a-zA-Z0-9_]*)$/.exec(rawArgs.trim());
      const listExpr = asMatch ? asMatch[1].trim() : rawArgs.trim();
      const alias = asMatch ? asMatch[2].trim() : 'item';
      const childrenHtml = rawBody ? compileBraceBlock(rawBody, ctx, depth + 1) : '';
      parts.push(`<div data-arx-each="${escapeHtml(listExpr)}" data-arx-as="${escapeHtml(alias)}" style="display:contents"><template>${childrenHtml}</template></div>`);
      continue;
    }

    const htmlTag = TAG_MAP[tagName] ?? tagName;
    const parsed = parseElementArgs(rawArgs, ctx);
    const attrs = [...parsed.attrs];

    if (parsed.hoverCss || parsed.tabletCss || parsed.mobileCss) {
      const elId = `e${ctx.nextElId++}`;
      attrs.push(`data-arx-el="${elId}"`);
      if (parsed.hoverCss) {
        ctx.scopedCssRules.push(`[data-arx-el="${elId}"]:hover{${withImportant(parsed.hoverCss)}}`);
      }
      if (parsed.tabletCss) {
        ctx.scopedCssRules.push(`@media (max-width:1024px){[data-arx-el="${elId}"]{${withImportant(parsed.tabletCss)}}}`);
      }
      if (parsed.mobileCss) {
        ctx.scopedCssRules.push(`@media (max-width:640px){[data-arx-el="${elId}"]{${withImportant(parsed.mobileCss)}}}`);
      }
    }

    if (parsed.styleCss) {
      if (parsed.styleCss.includes('{{')) {
        attrs.push(`data-arx-style="${escapeHtml(parsed.styleCss)}"`);
      }
      attrs.push(`style="${escapeHtml(parsed.styleCss)}"`);
    }

    const attrStr = attrs.length > 0 ? ` ${attrs.join(' ')}` : '';
    if (VOID_TAGS.has(htmlTag)) {
      parts.push(`<${htmlTag}${attrStr} />`);
      continue;
    }

    const textHtml = parsed.textParts.map(encodeTextWithExpressions).join('');
    const childrenHtml = rawBody ? compileBraceBlock(rawBody, ctx, depth + 1) : '';
    parts.push(`<${htmlTag}${attrStr}>${textHtml}${childrenHtml}</${htmlTag}>`);
  }

  return parts.join('');
}

export function compileBraceInterfaces(source: string): BraceCompileResult {
  const routes: BraceCompiledRoute[] = [];
  const ctx: CompileCtx = {
    clickHandlers: [],
    scopedCssRules: [],
    nextElId: 1,
  };

  const re = /(?:^|[\r\n])\s*interface\s+(?=["'])/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source)) !== null) {
    const startIdx = m.index + m[0].length;
    const sc = new BraceScanner(source);
    sc.pos = startIdx;

    const route = sc.readString() ?? '/';
    sc.skipWsAndComments();
    let title = 'ARX App';
    if (sc.peek() === '"' || sc.peek() === "'") {
      title = sc.readString() ?? title;
    }
    sc.skipWsAndComments();
    const rawArgs = sc.peek() === '(' ? sc.readBalanced('(', ')') : '';
    sc.skipWsAndComments();
    if (sc.peek() !== '{') continue;
    const rawBody = sc.readBalanced('{', '}');

    const rootParts: string[] = ['position:relative', 'width:100%', 'min-height:100vh'];
    if (rawArgs) {
      const parsed = parseElementArgs(rawArgs, ctx);
      if (parsed.styleCss) {
        const cleaned = parsed.styleCss
          .split(';')
          .map((d) => d.trim())
          .filter((d) => d && !/^width\s*:\s*\d+(?:\.\d+)?px$/i.test(d))
          .join(';');
        if (cleaned) rootParts.push(cleaned);
      }
    }

    const innerHtml = compileBraceBlock(rawBody, ctx, 0);
    const bodyHtml = `<div style="${escapeHtml(rootParts.join(';'))}">${innerHtml}</div>`;
    routes.push({ route, title, bodyHtml });
    re.lastIndex = sc.pos;
  }

  return {
    routes,
    clickHandlers: ctx.clickHandlers,
    scopedCss: ctx.scopedCssRules.join('\n'),
  };
}
