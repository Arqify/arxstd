import zlib from 'node:zlib';

const SPACING: Record<string, string> = {
  '0': '0px', '1': '4px', '1.5': '6px', '2': '8px', '2.5': '10px', '3': '12px',
  '3.5': '14px', '4': '16px', '5': '20px', '6': '24px', '8': '32px', '10': '40px',
  '12': '48px', '16': '64px', '20': '80px',
};

const FONT_SIZE: Record<string, string> = {
  xs: '12px', sm: '14px', base: '16px', lg: '18px', xl: '20px',
  '2xl': '24px', '3xl': '30px', '4xl': '36px', '5xl': '48px',
};

const FONT_WEIGHT: Record<string, string> = {
  normal: '400', medium: '500', semibold: '600', bold: '700',
};

const COLORS: Record<string, string> = {
  white: '#ffffff', black: '#000000', transparent: 'transparent',
  'neutral-100': '#f5f5f5', 'neutral-200': '#e5e5e5', 'neutral-400': '#a3a3a3',
  'neutral-500': '#737373', 'neutral-700': '#404040', 'neutral-900': '#171717',
};

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function sanitizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (/^(https?:\/\/|\/|#)/i.test(trimmed)) return trimmed;
  return '#';
}

function resolveColor(token: string): string | null {
  if (token.startsWith('[') && token.endsWith(']')) return token.slice(1, -1);
  return COLORS[token] ?? null;
}

export function compileClxToCss(clx: string): string {
  const decls: string[] = [];
  for (const raw of clx.split(/\s+/).filter(Boolean)) {
    if (raw.startsWith('hover:') || raw.startsWith('md:') || raw.startsWith('sm:')) continue;
    if (raw === 'flex') decls.push('display:flex');
    else if (raw === 'grid') decls.push('display:grid');
    else if (raw === 'flex-col') decls.push('flex-direction:column');
    else if (raw === 'flex-row') decls.push('flex-direction:row');
    else if (raw === 'items-center') decls.push('align-items:center');
    else if (raw === 'items-start') decls.push('align-items:flex-start');
    else if (raw === 'justify-between') decls.push('justify-content:space-between');
    else if (raw === 'justify-center') decls.push('justify-content:center');
    else if (raw === 'w-full') decls.push('width:100%');
    else if (raw === 'min-h-screen') decls.push('min-height:100vh');
    else if (raw === 'cursor-pointer') decls.push('cursor:pointer');
    else if (raw === 'tracking-tight') decls.push('letter-spacing:-0.025em');
    else if (raw === 'max-w-xl') decls.push('max-width:576px');
    else if (raw === 'rounded') decls.push('border-radius:6px');
    else if (raw === 'rounded-full') decls.push('border-radius:9999px');
    else if (raw === 'border-b') decls.push('border-bottom:1px solid #ebebeb');
    else if (raw.startsWith('p-') && SPACING[raw.slice(2)]) decls.push(`padding:${SPACING[raw.slice(2)]}`);
    else if (raw.startsWith('px-') && SPACING[raw.slice(3)]) decls.push(`padding-left:${SPACING[raw.slice(3)]};padding-right:${SPACING[raw.slice(3)]}`);
    else if (raw.startsWith('py-') && SPACING[raw.slice(3)]) decls.push(`padding-top:${SPACING[raw.slice(3)]};padding-bottom:${SPACING[raw.slice(3)]}`);
    else if (raw.startsWith('gap-') && SPACING[raw.slice(4)]) decls.push(`gap:${SPACING[raw.slice(4)]}`);
    else if (raw.startsWith('bg-')) {
      const c = resolveColor(raw.slice(3));
      if (c) decls.push(`background-color:${c}`);
    } else if (raw.startsWith('text-')) {
      const rest = raw.slice(5);
      if (FONT_SIZE[rest]) decls.push(`font-size:${FONT_SIZE[rest]}`);
      else {
        const c = resolveColor(rest);
        if (c) decls.push(`color:${c}`);
      }
    } else if (raw.startsWith('font-') && FONT_WEIGHT[raw.slice(5)]) {
      decls.push(`font-weight:${FONT_WEIGHT[raw.slice(5)]}`);
    } else if (raw.startsWith('border-')) {
      const c = resolveColor(raw.slice(7));
      if (c) decls.push(`border-color:${c}`);
    }
  }
  return decls.join(';');
}

export function minifyCss(css: string): string {
  const preserved: string[] = [];
  const masked = css.replace(/url\((?:"[^"]*"|'[^']*'|[^)]*)\)|"(?:\\.|[^"])*"|'(?:\\.|[^'])*'/g, (m) => {
    const token = `__ARX_CSS_LIT_${preserved.length}__`;
    preserved.push(m);
    return token;
  });
  let minified = masked
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([{}:;,>])\s*/g, '$1')
    .replace(/;}/g, '}')
    .trim();
  for (let i = 0; i < preserved.length; i += 1) {
    minified = minified.replace(`__ARX_CSS_LIT_${i}__`, () => preserved[i]);
  }
  return minified;
}

export function minifyJs(js: string): string {
  let out = '';
  let i = 0;
  let quote: string | null = null;
  let inLineComment = false;
  let inBlockComment = false;
  let lastNonWs = '';

  while (i < js.length) {
    const ch = js[i];
    const next = js[i + 1] ?? '';

    if (inLineComment) {
      if (ch === '\n') {
        inLineComment = false;
        if (lastNonWs && !/[{;,([]/.test(lastNonWs)) out += '\n';
      }
      i += 1;
      continue;
    }
    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i += 2;
      } else {
        i += 1;
      }
      continue;
    }
    if (quote) {
      out += ch;
      if (ch === '\\' && i + 1 < js.length) {
        out += js[i + 1];
        i += 2;
        continue;
      }
      if (ch === quote) quote = null;
      i += 1;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      out += ch;
      lastNonWs = ch;
      i += 1;
      continue;
    }
    if (ch === '/' && next === '/') {
      inLineComment = true;
      i += 2;
      continue;
    }
    if (ch === '/' && next === '*') {
      inBlockComment = true;
      i += 2;
      continue;
    }
    if (/\s/.test(ch)) {
      let j = i;
      let sawNewline = false;
      while (j < js.length && /\s/.test(js[j])) {
        if (js[j] === '\n') sawNewline = true;
        j += 1;
      }
      const after = js[j] ?? '';
      if (/[a-zA-Z0-9_$]/.test(lastNonWs) && /[a-zA-Z0-9_$]/.test(after)) {
        out += sawNewline ? '\n' : ' ';
      } else if (sawNewline && lastNonWs && !/[{;,([+\-*/=<>!&|?:]/.test(lastNonWs) && after && !/[}\]),.;:]/.test(after)) {
        out += ';';
        lastNonWs = ';';
      }
      i = j;
      continue;
    }
    out += ch;
    lastNonWs = ch;
    i += 1;
  }
  return out.trim();
}

export function minifyHtml(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/>\s+</g, '><')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function measureBytes(content: string): { bytes: number; gzipBytes: number } {
  const buf = Buffer.from(content, 'utf8');
  return { bytes: buf.length, gzipBytes: zlib.gzipSync(buf, { level: 9 }).length };
}
