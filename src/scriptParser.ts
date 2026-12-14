import { parseArxExpr, registerLambdaBlockParser, type ParserCursor } from './exprParser';
import type {
  ArxEnumDecl,
  ArxExpr,
  ArxModelParam,
  ArxScriptFnDecl,
  ArxScriptStmt,
} from './types';

function parseCond(c: ParserCursor): ArxExpr {
  if (c.match('lparen')) {
    const cond = parseArxExpr(c);
    c.expect('rparen', "Expected ')' after condition");
    return cond;
  }
  return parseArxExpr(c);
}

export function parseScriptBlock(c: ParserCursor): ArxScriptStmt[] {
  const stmts: ArxScriptStmt[] = [];
  if (!c.expect('lbrace', "Expected '{'")) return stmts;
  while (c.peek().kind !== 'rbrace' && c.peek().kind !== 'eof') {
    const before = c.peek();
    const stmt = parseScriptStmt(c);
    if (stmt) stmts.push(stmt);
    if (c.peek() === before) c.next();
  }
  c.expect('rbrace', "Expected '}'");
  return stmts;
}

registerLambdaBlockParser(parseScriptBlock);

export function parseEnumDecl(c: ParserCursor): ArxEnumDecl | null {
  const start = c.next();
  const nameTok = c.expect('ident', 'Expected enum name');
  if (!nameTok) return null;
  const members: Array<{ name: string; value?: string | number }> = [];
  if (c.expect('lbrace', "Expected '{' in enum")) {
    while (c.peek().kind !== 'rbrace' && c.peek().kind !== 'eof') {
      const mTok = c.expect('ident', 'Expected enum member name');
      if (!mTok) break;
      let val: string | number | undefined;
      if (c.match('eq')) {
        const vTok = c.peek();
        if (vTok.kind === 'string') val = c.next().value;
        else if (vTok.kind === 'number') val = Number(c.next().value);
      }
      members.push({ name: mTok.value, value: val });
      c.match('comma');
    }
    c.expect('rbrace', "Expected '}' to close enum");
  }
  return { kind: 'enum', name: nameTok.value, members, line: start.line, column: start.column };
}

export function parseScriptFnDecl(c: ParserCursor): ArxScriptFnDecl | null {
  const start = c.next();
  const nameTok = c.expect('ident', 'Expected function name');
  if (!nameTok) return null;
  const params: ArxModelParam[] = [];
  let restParam: string | undefined;
  if (c.match('lparen')) {
    while (c.peek().kind !== 'rparen' && c.peek().kind !== 'eof') {
      if (c.match('spread')) {
        const rTok = c.expect('ident', 'Expected rest parameter name');
        if (rTok) restParam = rTok.value;
        c.match('comma');
        break;
      }
      const pTok = c.expect('ident', 'Expected parameter name');
      if (!pTok) break;
      let typeAnnotation: string | undefined;
      if (c.match('colon') && c.peek().kind === 'ident') {
        typeAnnotation = c.next().value;
        if (c.match('lbracket')) {
          c.match('rbracket');
          typeAnnotation = `${typeAnnotation}[]`;
        }
      }
      let defaultValue: ArxExpr | undefined;
      if (c.match('eq')) defaultValue = parseArxExpr(c);
      params.push({ name: pTok.value, typeAnnotation, defaultValue });
      c.match('comma');
    }
    c.expect('rparen', "Expected ')'");
  }
  if (c.match('colon') && c.peek().kind === 'ident') c.next();
  if (c.match('fatArrow')) {
    return {
      kind: 'scriptFn',
      name: nameTok.value,
      params,
      restParam,
      body: [],
      returnExpr: parseArxExpr(c),
      line: start.line,
      column: start.column,
    };
  }
  const body = parseScriptBlock(c);
  return {
    kind: 'scriptFn',
    name: nameTok.value,
    params,
    restParam,
    body,
    line: start.line,
    column: start.column,
  };
}

function parseVarDecl(c: ParserCursor): ArxScriptStmt {
  const tok = c.next();
  const declKind = 'const' as const;

  if (c.match('lbrace')) {
    const destructObj: string[] = [];
    let destructObjRest: string | undefined;
    while (c.peek().kind !== 'rbrace' && c.peek().kind !== 'eof') {
      const before = c.peek();
      if (c.match('spread')) {
        const r = c.expect('ident', 'Expected rest property name');
        if (r) destructObjRest = r.value;
        c.match('comma');
        break;
      }
      const k = c.expect('ident', 'Expected destructured property');
      if (k) destructObj.push(k.value);
      c.match('comma');
      if (c.peek() === before) c.next();
    }
    c.expect('rbrace', "Expected '}'");
    c.expect('eq', "Expected '=' in destructuring");
    return {
      kind: 'varDecl',
      declKind,
      name: '',
      destructObj,
      destructObjRest,
      init: parseArxExpr(c),
      line: tok.line,
      column: tok.column,
    };
  }

  if (c.match('lbracket')) {
    const destructArr: string[] = [];
    let destructArrRest: string | undefined;
    while (c.peek().kind !== 'rbracket' && c.peek().kind !== 'eof') {
      const before = c.peek();
      if (c.match('spread')) {
        const r = c.expect('ident', 'Expected rest item name');
        if (r) destructArrRest = r.value;
        c.match('comma');
        break;
      }
      const k = c.expect('ident', 'Expected destructured item');
      if (k) destructArr.push(k.value);
      c.match('comma');
      if (c.peek() === before) c.next();
    }
    c.expect('rbracket', "Expected ']'");
    c.expect('eq', "Expected '=' in destructuring");
    return {
      kind: 'varDecl',
      declKind,
      name: '',
      destructArr,
      destructArrRest,
      init: parseArxExpr(c),
      line: tok.line,
      column: tok.column,
    };
  }

  const nameTok = c.expect('ident', `Expected variable name after '${declKind}'`);
  if (c.match('colon') && c.peek().kind === 'ident') c.next();
  let init: ArxExpr = { kind: 'literal', value: null };
  if (c.match('eq')) init = parseArxExpr(c);
  return { kind: 'varDecl', declKind, name: nameTok?.value ?? '_', init, line: tok.line, column: tok.column };
}

function parseIfStmt(c: ParserCursor): ArxScriptStmt {
  const tok = c.next();
  const condition = parseCond(c);
  const thenBody =
    c.peek().kind === 'lbrace'
      ? parseScriptBlock(c)
      : (() => {
          const single = parseScriptStmt(c);
          return single ? [single] : [];
        })();
  let elseBody: ArxScriptStmt[] | undefined;
  if (c.peek().kind === 'ident' && c.peek().value === 'else') {
    c.next();
    if (c.peek().kind === 'ident' && c.peek().value === 'if') {
      elseBody = [parseIfStmt(c)];
    } else if (c.peek().kind === 'lbrace') {
      elseBody = parseScriptBlock(c);
    } else {
      const single = parseScriptStmt(c);
      elseBody = single ? [single] : [];
    }
  }
  return { kind: 'if', condition, thenBody, elseBody, line: tok.line, column: tok.column };
}

function parseSwitchStmt(c: ParserCursor): ArxScriptStmt {
  const tok = c.next();
  const discriminant = parseCond(c);
  const cases: Array<{ test: ArxExpr | null; body: ArxScriptStmt[] }> = [];
  if (c.expect('lbrace', "Expected '{' in switch")) {
    while (c.peek().kind !== 'rbrace' && c.peek().kind !== 'eof') {
      if (c.peek().kind === 'ident' && c.peek().value === 'case') {
        c.next();
        const test = parseArxExpr(c);
        c.expect('colon', "Expected ':' after case value");
        const body: ArxScriptStmt[] = [];
        while (
          c.peek().kind !== 'rbrace' &&
          c.peek().kind !== 'eof' &&
          !(c.peek().kind === 'ident' && (c.peek().value === 'case' || c.peek().value === 'default'))
        ) {
          const st = parseScriptStmt(c);
          if (st) body.push(st);
        }
        cases.push({ test, body });
      } else if (c.peek().kind === 'ident' && c.peek().value === 'default') {
        c.next();
        c.expect('colon', "Expected ':' after default");
        const body: ArxScriptStmt[] = [];
        while (
          c.peek().kind !== 'rbrace' &&
          c.peek().kind !== 'eof' &&
          !(c.peek().kind === 'ident' && c.peek().value === 'case')
        ) {
          const st = parseScriptStmt(c);
          if (st) body.push(st);
        }
        cases.push({ test: null, body });
      } else {
        c.next();
      }
    }
    c.expect('rbrace', "Expected '}' to close switch");
  }
  return { kind: 'switch', discriminant, cases, line: tok.line, column: tok.column };
}

function parseForStmt(c: ParserCursor): ArxScriptStmt {
  const tok = c.next();
  const hasParen = c.match('lparen');

  // Check `for (const x of/in iterable)` or `for x in iterable`
  const p0 = c.peek(0);
  const p1 = c.peek(1);
  const p2 = c.peek(2);
  const isDeclOf =
    p0.kind === 'ident' &&
    (p0.value === 'const' || p0.value === 'let') &&
    p1.kind === 'ident' &&
    p2.kind === 'ident' &&
    (p2.value === 'of' || p2.value === 'in');
  const isBareOf =
    p0.kind === 'ident' &&
    p1.kind === 'ident' &&
    (p1.value === 'of' || p1.value === 'in');

  if (isDeclOf || isBareOf) {
    if (isDeclOf) c.next();
    const varName = c.next().value;
    c.next(); // consume 'of' or 'in'
    const iterable = parseArxExpr(c);
    if (hasParen) c.expect('rparen', "Expected ')' after for-of");
    const body = parseScriptBlock(c);
    return { kind: 'forOf', varName, iterable, body, line: tok.line, column: tok.column };
  }

  // Classic JS for: `for (let i = 0; i < 5; i++) { ... }`
  const init = parseScriptStmt(c) ?? undefined;
  const condition = c.peek().kind !== 'rparen' ? parseArxExpr(c) : undefined;
  const update = c.peek().kind !== 'rparen' ? (parseScriptStmt(c) ?? undefined) : undefined;
  if (hasParen) c.expect('rparen', "Expected ')' after for header");
  const body = parseScriptBlock(c);
  return { kind: 'forClassic', init, condition, update, body, line: tok.line, column: tok.column };
}

function parseTryStmt(c: ParserCursor): ArxScriptStmt {
  const tok = c.next();
  const tryBody = parseScriptBlock(c);
  let catchParam: string | undefined;
  let catchBody: ArxScriptStmt[] | undefined;
  let finallyBody: ArxScriptStmt[] | undefined;

  if (c.peek().kind === 'ident' && c.peek().value === 'catch') {
    c.next();
    if (c.match('lparen')) {
      const p = c.expect('ident', 'Expected catch parameter');
      if (p) catchParam = p.value;
      c.expect('rparen', "Expected ')'");
    }
    catchBody = parseScriptBlock(c);
  }
  if (c.peek().kind === 'ident' && c.peek().value === 'finally') {
    c.next();
    finallyBody = parseScriptBlock(c);
  }
  return { kind: 'try', tryBody, catchParam, catchBody, finallyBody, line: tok.line, column: tok.column };
}

export function parseScriptStmt(c: ParserCursor): ArxScriptStmt | null {
  const tok = c.peek();
  if (tok.kind === 'eof' || tok.kind === 'rbrace') return null;

  if (tok.kind === 'ident') {
    if (tok.value === 'const') return parseVarDecl(c);
    if (tok.value === 'if') return parseIfStmt(c);
    if (tok.value === 'switch') return parseSwitchStmt(c);
    if (tok.value === 'while') {
      c.next();
      const condition = parseCond(c);
      const body = parseScriptBlock(c);
      return { kind: 'while', condition, body, line: tok.line, column: tok.column };
    }
    if (tok.value === 'do') {
      c.next();
      const body = parseScriptBlock(c);
      if (c.peek().kind === 'ident' && c.peek().value === 'while') c.next();
      const condition = parseCond(c);
      return { kind: 'doWhile', body, condition, line: tok.line, column: tok.column };
    }
    if (tok.value === 'for') return parseForStmt(c);
    if (tok.value === 'break') {
      c.next();
      return { kind: 'break', line: tok.line, column: tok.column };
    }
    if (tok.value === 'continue') {
      c.next();
      return { kind: 'continue', line: tok.line, column: tok.column };
    }
    if (tok.value === 'return') {
      c.next();
      const nextTok = c.peek();
      if (nextTok.kind === 'rbrace' || nextTok.kind === 'eof' || nextTok.line > tok.line) {
        return { kind: 'return', line: tok.line, column: tok.column };
      }
      return { kind: 'return', value: parseArxExpr(c), line: tok.line, column: tok.column };
    }
    if (tok.value === 'throw') {
      c.next();
      return { kind: 'throw', value: parseArxExpr(c), line: tok.line, column: tok.column };
    }
    if (tok.value === 'try') return parseTryStmt(c);
    if (tok.value === 'fn') return parseScriptFnDecl(c);
  }

  const expr = parseArxExpr(c);
  const next = c.peek();
  if (next.kind === 'plusPlus' || next.kind === 'minusMinus') {
    const op = c.next().value as '++' | '--';
    return { kind: 'update', target: expr, op, line: tok.line, column: tok.column };
  }
  if (
    (next.kind === 'eq' && next.value === '=') ||
    next.kind === 'plusEq' ||
    next.kind === 'minusEq' ||
    next.kind === 'starEq' ||
    next.kind === 'slashEq' ||
    next.kind === 'percentEq'
  ) {
    const op = c.next().value as '=' | '+=' | '-=' | '*=' | '/=' | '%=';
    const value = parseArxExpr(c);
    return { kind: 'assign', target: expr, op, value, line: tok.line, column: tok.column };
  }

  return { kind: 'expr', expr, line: tok.line, column: tok.column };
}
