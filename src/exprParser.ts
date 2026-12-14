import { MAX_AST_DEPTH } from './security';
import type { ArxActionStmt, ArxArg, ArxDiagnostic, ArxExpr, ArxScriptStmt, ArxToken, ArxTokenKind } from './types';

let lambdaBlockParser: ((c: ParserCursor) => ArxScriptStmt[]) | null = null;
export function registerLambdaBlockParser(fn: (c: ParserCursor) => ArxScriptStmt[]): void {
  lambdaBlockParser = fn;
}

export interface ParserCursor {
  peek(offset?: number): ArxToken;
  next(): ArxToken;
  match(kind: ArxTokenKind, value?: string): boolean;
  expect(kind: ArxTokenKind, message: string): ArxToken | null;
  readonly diagnostics: ArxDiagnostic[];
}

let activeExprDepth = 0;

export function parseArxExpr(c: ParserCursor): ArxExpr {
  if (activeExprDepth >= MAX_AST_DEPTH) {
    const tok = c.peek();
    c.diagnostics.push({
      severity: 'error',
      code: 'max_nesting_depth',
      message: `Maximum expression nesting depth (${MAX_AST_DEPTH}) exceeded.`,
      line: tok.line,
      column: tok.column,
    });
    if (tok.kind !== 'eof') c.next();
    return { kind: 'literal', value: null };
  }
  activeExprDepth += 1;
  try {
    const cond = parsePipe(c);
    if (c.match('question')) {
      const consequent = parseArxExpr(c);
      c.expect('colon', "Expected ':' in ternary expression");
      const alternate = parseArxExpr(c);
      return { kind: 'ternary', condition: cond, consequent, alternate };
    }
    return cond;
  } finally {
    activeExprDepth -= 1;
  }
}

function parsePipe(c: ParserCursor): ArxExpr {
  let left = parseLogicalOr(c);
  while (c.peek().kind === 'pipeArrow') {
    const op = c.next().value;
    const right = parseLogicalOr(c);
    left = { kind: 'binary', op, left, right };
  }
  return left;
}

function parseLogicalOr(c: ParserCursor): ArxExpr {
  let left = parseLogicalAnd(c);
  while (c.peek().kind === 'or' || c.peek().kind === 'nullish') {
    const op = c.next().value;
    const right = parseLogicalAnd(c);
    left = { kind: 'binary', op, left, right };
  }
  return left;
}

function parseLogicalAnd(c: ParserCursor): ArxExpr {
  let left = parseComparison(c);
  while (c.peek().kind === 'and') {
    const op = c.next().value;
    const right = parseComparison(c);
    left = { kind: 'binary', op, left, right };
  }
  return left;
}

function parseComparison(c: ParserCursor): ArxExpr {
  const startLine = c.peek().line;
  let left = parseAdditive(c);
  while (
    (c.peek().kind === 'eq' && c.peek().value === '==') ||
    c.peek().kind === 'eqStrict' ||
    c.peek().kind === 'neq' ||
    c.peek().kind === 'neqStrict' ||
    c.peek().kind === 'lt' ||
    c.peek().kind === 'lte' ||
    c.peek().kind === 'gt' ||
    c.peek().kind === 'gte'
  ) {
    if (
      c.peek().kind === 'lt' &&
      c.peek(1).kind === 'ident' &&
      (c.peek().line > startLine || c.peek(1).value === 'interface' || c.peek(1).value === 'page')
    ) {
      break;
    }
    const op = c.next().value;
    const right = parseAdditive(c);
    left = { kind: 'binary', op, left, right };
  }
  return left;
}

function parseAdditive(c: ParserCursor): ArxExpr {
  let left = parseMultiplicative(c);
  while (c.peek().kind === 'plus' || c.peek().kind === 'minus') {
    const op = c.next().value;
    const right = parseMultiplicative(c);
    left = { kind: 'binary', op, left, right };
  }
  if (c.match('range')) {
    const to = parseAdditive(c);
    return { kind: 'range', from: left, to };
  }
  return left;
}

function parseMultiplicative(c: ParserCursor): ArxExpr {
  let left = parseExponent(c);
  while (c.peek().kind === 'star' || c.peek().kind === 'slash' || c.peek().kind === 'percent') {
    const op = c.next().value;
    const right = parseExponent(c);
    left = { kind: 'binary', op, left, right };
  }
  return left;
}

function parseExponent(c: ParserCursor): ArxExpr {
  const left = parsePostfix(c);
  if (c.peek().kind === 'starStar') {
    const op = c.next().value;
    const right = parseExponent(c);
    return { kind: 'binary', op, left, right };
  }
  return left;
}

function parsePostfix(c: ParserCursor): ArxExpr {
  let expr = parsePrimary(c);
  while (true) {
    if (c.match('optChain')) {
      const part = c.expect('ident', 'Expected property name after "?."');
      if (part) expr = { kind: 'optMember', object: expr, property: part.value };
      continue;
    }
    if (c.match('lbracket')) {
      const idx = parseArxExpr(c);
      c.expect('rbracket', "Expected ']'");
      expr = { kind: 'index', object: expr, index: idx };
      continue;
    }
    if (c.match('dot')) {
      const part = c.expect('ident', 'Expected property name after "."');
      if (!part) break;
      if (c.peek().kind === 'lparen') {
        const args = parseArxArgList(c);
        const callee =
          expr.kind === 'ident'
            ? `${expr.name}.${part.value}`
            : expr.kind === 'member'
              ? `${expr.path.join('.')}.${part.value}`
              : part.value;
        expr = { kind: 'call', callee, targetExpr: expr, methodName: part.value, args };
      } else if (expr.kind === 'ident') {
        expr = { kind: 'member', path: [expr.name, part.value] };
      } else if (expr.kind === 'member') {
        expr = { kind: 'member', path: [...expr.path, part.value] };
      } else {
        expr = { kind: 'optMember', object: expr, property: part.value };
      }
      continue;
    }
    break;
  }
  return expr;
}

function isLambdaStart(c: ParserCursor): boolean {
  if (c.peek().kind === 'ident' && c.peek(1).kind === 'fatArrow') return true;
  if (c.peek().kind !== 'lparen') return false;
  let k = 1;
  while (c.peek(k).kind !== 'eof' && c.peek(k).kind !== 'rparen') {
    if (c.peek(k).kind !== 'ident' && c.peek(k).kind !== 'comma') return false;
    k += 1;
  }
  return c.peek(k).kind === 'rparen' && c.peek(k + 1).kind === 'fatArrow';
}

function parsePrimary(c: ParserCursor): ArxExpr {
  const tok = c.peek();
  if (tok.kind === 'minus' || tok.kind === 'bang') {
    const op = c.next().value;
    return { kind: 'unary', op, arg: parseExponent(c) };
  }
  if (tok.kind === 'spread') {
    c.next();
    return { kind: 'spread', arg: parseArxExpr(c) };
  }
  if (isLambdaStart(c)) {
    const params: string[] = [];
    if (c.match('lparen')) {
      while (c.peek().kind !== 'rparen' && c.peek().kind !== 'eof') {
        const p = c.expect('ident', 'Expected lambda parameter');
        if (p) params.push(p.value);
        c.match('comma');
      }
      c.expect('rparen', "Expected ')'");
    } else {
      params.push(c.next().value);
    }
    c.expect('fatArrow', "Expected '=>'");
    if (c.peek().kind === 'lbrace' && lambdaBlockParser) {
      const bodyStmts = lambdaBlockParser(c);
      return { kind: 'lambda', params, body: { kind: 'literal', value: null }, bodyStmts };
    }
    return { kind: 'lambda', params, body: parseArxExpr(c) };
  }
  if (tok.kind === 'lparen') {
    c.next();
    const inner = parseArxExpr(c);
    c.expect('rparen', "Expected ')'");
    return inner;
  }
  if (tok.kind === 'string' || tok.kind === 'color') {
    c.next();
    return tok.unit === 'interp'
      ? { kind: 'literal', value: tok.value, interp: true }
      : { kind: 'literal', value: tok.value };
  }
  if (tok.kind === 'number') {
    c.next();
    if (tok.unit && tok.unit !== 'px') {
      return { kind: 'literal', value: `${tok.value}${tok.unit}` };
    }
    return { kind: 'literal', value: Number(tok.value) };
  }
  if (tok.kind === 'lbrace') return parseObjectExpr(c);
  if (tok.kind === 'lbracket') return parseArrayExpr(c);
  if (tok.kind === 'ident') {
    c.next();
    if (tok.value === 'true') return { kind: 'literal', value: true };
    if (tok.value === 'false') return { kind: 'literal', value: false };
    if (tok.value === 'null') return { kind: 'literal', value: null };
    if (c.peek().kind === 'lparen') {
      const args = parseArxArgList(c);
      return { kind: 'call', callee: tok.value, args };
    }
    return { kind: 'ident', name: tok.value };
  }
  c.next();
  return { kind: 'literal', value: tok.value };
}

function parseObjectExpr(c: ParserCursor): ArxExpr {
  c.next();
  const entries: Array<{ key: string; value: ArxExpr; spread?: boolean }> = [];
  while (c.peek().kind !== 'rbrace' && c.peek().kind !== 'eof') {
    const before = c.peek();
    if (c.match('spread')) {
      entries.push({ key: '...', value: parseArxExpr(c), spread: true });
      c.match('comma');
      continue;
    }
    const kTok = c.peek();
    if (kTok.kind === 'ident' || kTok.kind === 'string') {
      const key = c.next().value;
      if (c.match('colon') || c.match('eq')) {
        entries.push({ key, value: parseArxExpr(c) });
      } else {
        entries.push({ key, value: { kind: 'ident', name: key } });
      }
    } else {
      c.next();
    }
    c.match('comma');
    if (c.peek() === before) c.next();
  }
  c.expect('rbrace', "Expected '}'");
  return { kind: 'object', entries };
}

function parseArrayExpr(c: ParserCursor): ArxExpr {
  c.next();
  const items: ArxExpr[] = [];
  while (c.peek().kind !== 'rbracket' && c.peek().kind !== 'eof') {
    const before = c.peek();
    items.push(parseArxExpr(c));
    c.match('comma');
    if (c.peek() === before) c.next();
  }
  c.expect('rbracket', "Expected ']'");
  return { kind: 'array', items };
}

export function parseArxArgList(c: ParserCursor): ArxArg[] {
  const args: ArxArg[] = [];
  if (!c.match('lparen')) return args;
  while (c.peek().kind !== 'rparen' && c.peek().kind !== 'eof') {
    const before = c.peek();
    args.push(parseArxArg(c));
    c.match('comma');
    if (c.peek() === before) c.next();
  }
  c.expect('rparen', "Expected ')'");
  return args;
}

export function parseArxArg(c: ParserCursor): ArxArg {
  const tok = c.peek();
  const nextTok = c.peek(1);
  const isNamedEq = (tok.kind === 'ident' || tok.kind === 'directive') && nextTok.kind === 'eq' && nextTok.value === '=';
  const isEventArrow =
    nextTok.kind === 'fatArrow' &&
    (tok.kind === 'directive' || (tok.kind === 'ident' && /^on[A-Z]/.test(tok.value)));
  if (isNamedEq || isEventArrow) {
    const prefix = tok.kind === 'directive' ? `@${tok.value}` : tok.value;
    c.next();
    const op = c.next();
    if (
      op.kind === 'fatArrow' ||
      (op.kind === 'eq' &&
        /^on[A-Z]/.test(prefix) &&
        (c.peek().kind === 'lbrace' || (c.peek().kind === 'lparen' && c.peek(1).kind === 'rparen' && c.peek(2).kind === 'fatArrow')))
    ) {
      const wrappedInBraces = op.kind === 'eq' && c.match('lbrace');
      if (c.peek().kind === 'lparen' && c.peek(1).kind === 'rparen' && c.peek(2).kind === 'fatArrow') {
        c.next();
        c.next();
        c.next();
      }
      if (c.peek().kind === 'lbrace') {
        c.next();
        const stmts: ArxActionStmt[] = [];
        while (c.peek().kind !== 'eof' && c.peek().kind !== 'rbrace') {
          const st = parseArxActionStmt(c);
          if (st) stmts.push(st);
          if (c.peek().kind === 'comma') c.next();
        }
        c.expect('rbrace', "Expected '}' after action block");
        if (wrappedInBraces) c.expect('rbrace', "Expected '}' after event handler");
        const encoded: ArxExpr = {
          kind: 'object',
          entries: [{ key: '__actions', value: { kind: 'literal', value: JSON.stringify(stmts) } }],
        };
        return { name: prefix, value: encoded, line: tok.line, column: tok.column };
      }
      const stmt = parseArxActionStmt(c);
      if (wrappedInBraces) c.expect('rbrace', "Expected '}' after event handler");
      const encoded: ArxExpr = stmt
        ? {
            kind: 'object',
            entries: [
              { key: '__action', value: { kind: 'literal', value: JSON.stringify(stmt) } },
            ],
          }
        : { kind: 'literal', value: null };
      return { name: prefix, value: encoded, line: tok.line, column: tok.column };
    }
    return { name: prefix, value: parseArxExpr(c), line: tok.line, column: tok.column };
  }
  return { value: parseArxExpr(c), line: tok.line, column: tok.column };
}

export function parseArxActionStmt(c: ParserCursor): ArxActionStmt | null {
  const tok = c.peek();
  if (tok.kind !== 'ident') {
    c.next();
    return null;
  }

  if (tok.value === 'return') {
    c.next();
    return {
      target: '__return',
      op: 'assign',
      args: [],
      value: parseArxExpr(c),
      line: tok.line,
      column: tok.column,
    };
  }

  if (tok.value === 'if') {
    c.next();
    const condition = parseArxExpr(c);
    const thenBranch = parseActionBlock(c);
    let elseBranch: ArxActionStmt[] | undefined;
    if (c.peek().kind === 'ident' && c.peek().value === 'else') {
      c.next();
      elseBranch = parseActionBlock(c);
    }
    return {
      kind: 'if',
      target: '',
      op: 'if',
      args: [],
      condition,
      thenBranch,
      elseBranch,
      line: tok.line,
      column: tok.column,
    };
  }

  if (tok.value === 'after' || tok.value === 'setTimeout' || tok.value === 'setInterval') {
    const kw = c.next().value;
    const timerMode: 'timeout' | 'interval' = kw === 'setInterval' ? 'interval' : 'timeout';
    let delayMs = 1000;
    let timerId: string | undefined;
    if (c.match('lparen')) {
      if (c.peek().kind === 'number') {
        const numTok = c.next();
        const numVal = Number(numTok.value) || 0;
        if (numTok.unit === 's') delayMs = Math.max(50, Math.round(numVal * 1000));
        else if (numTok.unit === 'ms') delayMs = Math.max(50, Math.round(numVal));
        else delayMs = Math.max(50, Math.round(numVal));
      }
      if (c.match('comma') && c.peek().kind === 'string') {
        timerId = c.next().value;
      }
      c.expect('rparen', "Expected ')' after timer duration");
    }
    const thenBranch = parseActionBlock(c);
    return {
      kind: 'timer',
      target: timerId ?? `${timerMode}_${tok.line}`,
      op: 'timer',
      args: [],
      thenBranch,
      timerMode,
      delayMs,
      timerId,
      line: tok.line,
      column: tok.column,
    };
  }

  const target = c.next().value;
  if (c.match('dot')) {
    const methodTok = c.expect('ident', 'Expected method name');
    const propName = methodTok?.value ?? 'call';
    if (c.match('plusEq')) {
      return {
        target: `${target}.${propName}`,
        op: 'increment',
        args: [],
        value: parseArxExpr(c),
        line: tok.line,
        column: tok.column,
      };
    }
    if (c.match('minusEq')) {
      return {
        target: `${target}.${propName}`,
        op: 'increment',
        args: [],
        value: { kind: 'unary', op: '-', arg: parseArxExpr(c) },
        line: tok.line,
        column: tok.column,
      };
    }
    if (c.match('eq')) {
      return {
        target: `${target}.${propName}`,
        op: 'assign',
        args: [],
        value: parseArxExpr(c),
        line: tok.line,
        column: tok.column,
      };
    }
    const args = c.peek().kind === 'lparen' ? parseArxArgList(c) : [];
    return {
      target,
      op: 'call',
      method: propName,
      args,
      line: tok.line,
      column: tok.column,
    };
  }

  if (c.peek().kind === 'lparen') {
    const args = parseArxArgList(c);
    return { target, op: 'call', method: target, args, line: tok.line, column: tok.column };
  }

  if (c.match('plusEq')) {
    return { target, op: 'increment', args: [], value: parseArxExpr(c), line: tok.line, column: tok.column };
  }
  if (c.match('minusEq')) {
    return {
      target,
      op: 'increment',
      args: [],
      value: { kind: 'unary', op: '-', arg: parseArxExpr(c) },
      line: tok.line,
      column: tok.column,
    };
  }
  if (c.match('eq')) {
    if (
      c.peek().kind === 'ident' &&
      (c.peek().value === 'fetch' || c.peek().value === 'api') &&
      c.peek(1).kind === 'lparen'
    ) {
      c.next();
      const args = parseArxArgList(c);
      return { target, op: 'fetch', args, line: tok.line, column: tok.column };
    }
    const val = parseArxExpr(c);
    if (val.kind === 'unary' && val.op === '!') {
      return { target, op: 'toggle', args: [], line: tok.line, column: tok.column };
    }
    return { target, op: 'assign', args: [], value: val, line: tok.line, column: tok.column };
  }
  return { target, op: 'toggle', args: [], line: tok.line, column: tok.column };
}

export function parseActionBlock(c: ParserCursor): ArxActionStmt[] {
  const stmts: ArxActionStmt[] = [];
  if (!c.expect('lbrace', "Expected '{'")) return stmts;
  while (c.peek().kind !== 'rbrace' && c.peek().kind !== 'eof') {
    const s = parseArxActionStmt(c);
    if (s) stmts.push(s);
  }
  c.expect('rbrace', "Expected '}'");
  return stmts;
}
