import type { ArxDiagnostic, ArxToken, ArxTokenKind } from './types';

function isAlpha(ch: string): boolean {
  return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_' || ch === '$';
}

function isDigit(ch: string): boolean {
  return ch >= '0' && ch <= '9';
}

function isAlphaNum(ch: string): boolean {
  return isAlpha(ch) || isDigit(ch);
}

function isDirectiveChar(ch: string): boolean {
  return isAlpha(ch) || isDigit(ch) || ch === '-';
}

const CSS_UNITS = new Set(['px', 'rem', 'em', 'vh', 'vw', 'ms', 's', 'deg', 'fr']);

function isHexChar(ch: string): boolean {
  return isDigit(ch) || (ch >= 'a' && ch <= 'f') || (ch >= 'A' && ch <= 'F');
}

export function tokenizeArx(source: string): { tokens: ArxToken[]; diagnostics: ArxDiagnostic[] } {
  const tokens: ArxToken[] = [];
  const diagnostics: ArxDiagnostic[] = [];
  let i = 0;
  let line = 1;
  let col = 1;

  const push = (kind: ArxTokenKind, value: string, startLine: number, startCol: number, unit?: string) => {
    tokens.push(unit ? { kind, value, unit, line: startLine, column: startCol } : { kind, value, line: startLine, column: startCol });
  };

  const advance = (count = 1) => {
    for (let k = 0; k < count; k++) {
      if (source[i] === '\n') {
        line += 1;
        col = 1;
      } else {
        col += 1;
      }
      i += 1;
    }
  };

  while (i < source.length) {
    const ch = source[i];
    if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n' || ch === ';') {
      advance();
      continue;
    }

    // Line comment
    if (ch === '/' && source[i + 1] === '/') {
      while (i < source.length && source[i] !== '\n') advance();
      continue;
    }

    // Block comment
    if (ch === '/' && source[i + 1] === '*') {
      const sLine = line;
      const sCol = col;
      advance(2);
      while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) advance();
      if (i >= source.length) {
        diagnostics.push({
          severity: 'error',
          code: 'unterminated_comment',
          message: 'Unterminated block comment.',
          line: sLine,
          column: sCol,
        });
      } else {
        advance(2);
      }
      continue;
    }

    const sLine = line;
    const sCol = col;

    // Multi-char operators
    const three = source.slice(i, i + 3);
    if (three === '===') {
      push('eqStrict', '===', sLine, sCol);
      advance(3);
      continue;
    }
    if (three === '!==') {
      push('neqStrict', '!==', sLine, sCol);
      advance(3);
      continue;
    }
    if (three === '...') {
      push('spread', '...', sLine, sCol);
      advance(3);
      continue;
    }

    const two = source.slice(i, i + 2);
    const twoMap: Record<string, ArxTokenKind> = {
      '=>': 'fatArrow',
      '|>': 'pipeArrow',
      '->': 'arrow',
      '..': 'range',
      '==': 'eq',
      '!=': 'neq',
      '<=': 'lte',
      '>=': 'gte',
      '+=': 'plusEq',
      '-=': 'minusEq',
      '*=': 'starEq',
      '/=': 'slashEq',
      '%=': 'percentEq',
      '++': 'plusPlus',
      '--': 'minusMinus',
      '**': 'starStar',
      '??': 'nullish',
      '?.': 'optChain',
      '&&': 'and',
      '||': 'or',
    };
    if (twoMap[two]) {
      push(twoMap[two], two, sLine, sCol);
      advance(2);
      continue;
    }

    const singleMap: Record<string, ArxTokenKind> = {
      '{': 'lbrace',
      '}': 'rbrace',
      '(': 'lparen',
      ')': 'rparen',
      '[': 'lbracket',
      ']': 'rbracket',
      ',': 'comma',
      ':': 'colon',
      '.': 'dot',
      '=': 'eq',
      '<': 'lt',
      '>': 'gt',
      '+': 'plus',
      '-': 'minus',
      '*': 'star',
      '/': 'slash',
      '%': 'percent',
      '!': 'bang',
      '?': 'question',
    };
    if (singleMap[ch]) {
      push(singleMap[ch], ch, sLine, sCol);
      advance();
      continue;
    }

    // String literal ("..." or '...' or `...`)
    if (ch === '"' || ch === "'" || ch === '`') {
      const quote = ch;
      advance();
      let str = '';
      let closed = false;
      let hasInterp = false;
      while (i < source.length) {
        const cur = source[i];
        if (cur === '\\' && i + 1 < source.length) {
          const next = source[i + 1];
          const escMap: Record<string, string> = { n: '\n', t: '\t', r: '\r', '\\': '\\', '"': '"', "'": "'", '`': '`', $: '$' };
          str += escMap[next] ?? next;
          advance(2);
          continue;
        }
        if (cur === quote) {
          closed = true;
          advance();
          break;
        }
        if ((quote === '"' || quote === '`') && cur === '$' && source[i + 1] === '{') {
          hasInterp = true;
        }
        str += cur;
        advance();
      }
      if (!closed) {
        diagnostics.push({
          severity: 'error',
          code: 'unterminated_string',
          message: 'Unterminated string literal.',
          line: sLine,
          column: sCol,
        });
      }
      push('string', str, sLine, sCol, hasInterp ? 'interp' : undefined);
      continue;
    }

    // Hex color (#fff or #0a0a0a)
    if (ch === '#') {
      advance();
      let hex = '#';
      while (i < source.length && isHexChar(source[i])) {
        hex += source[i];
        advance();
      }
      if (hex.length !== 4 && hex.length !== 7 && hex.length !== 9) {
        diagnostics.push({
          severity: 'warning',
          code: 'invalid_hex_color',
          message: `Unusual hex color '${hex}'. Expected #RGB, #RRGGBB, or #RRGGBBAA.`,
          line: sLine,
          column: sCol,
        });
      }
      push('color', hex, sLine, sCol);
      continue;
    }

    // Directive (@site, @state, @mobile, etc.)
    if (ch === '@') {
      advance();
      let name = '';
      while (i < source.length && isDirectiveChar(source[i])) {
        name += source[i];
        advance();
      }
      if (!name) {
        diagnostics.push({
          severity: 'error',
          code: 'empty_directive',
          message: "Expected directive name after '@'.",
          line: sLine,
          column: sCol,
        });
      } else {
        push('directive', name, sLine, sCol);
      }
      continue;
    }

    // Number with optional unit (e.g. 300ms, 2.5s, 100%, 48px, 16rem)
    if (isDigit(ch)) {
      let num = '';
      while (i < source.length && isDigit(source[i])) {
        num += source[i];
        advance();
      }
      if (source[i] === '.' && i + 1 < source.length && isDigit(source[i + 1])) {
        num += '.';
        advance();
        while (i < source.length && isDigit(source[i])) {
          num += source[i];
          advance();
        }
      }
      let unit = '';
      if (source[i] === '%') {
        const afterPct = source[i + 1] ?? '';
        if (!isDigit(afterPct) && !isAlpha(afterPct) && afterPct !== '(' && afterPct !== '-' && afterPct !== ' ') {
          unit = '%';
          advance();
        }
      } else if (isAlpha(source[i])) {
        let j = i;
        while (j < source.length && isAlpha(source[j])) j += 1;
        const candidate = source.slice(i, j);
        if (CSS_UNITS.has(candidate)) {
          unit = candidate;
          advance(candidate.length);
        }
      }
      push('number', num, sLine, sCol, unit || undefined);
      continue;
    }

    // Identifier
    if (isAlpha(ch)) {
      let ident = '';
      while (i < source.length && isAlphaNum(source[i])) {
        ident += source[i];
        advance();
      }
      push('ident', ident, sLine, sCol);
      continue;
    }

    if (ch === '%' || ch === '&') {
      advance();
      push('ident', ch, sLine, sCol);
      continue;
    }

    // Non-ASCII Unicode characters (e.g. Bengali/CJK text, em-dash, currency symbols inside tag text)
    if (ch.charCodeAt(0) > 127) {
      let text = '';
      while (i < source.length && source[i].charCodeAt(0) > 127 && !/\s/.test(source[i])) {
        text += source[i];
        advance();
      }
      push('ident', text, sLine, sCol);
      continue;
    }

    diagnostics.push({
      severity: 'error',
      code: 'unexpected_char',
      message: `Unexpected character '${ch}'.`,
      line: sLine,
      column: sCol,
    });
    advance();
  }

  push('eof', '', line, col);
  return { tokens, diagnostics };
}
