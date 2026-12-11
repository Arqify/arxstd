import {
  parseActionBlock,
  parseArxExpr,
  type ParserCursor,
} from './exprParser';
import type {
  ArxExpr,
  ArxModelDecl,
  ArxModelField,
  ArxModelMethod,
  ArxModelParam,
} from './types';

function parseParamList(c: ParserCursor): ArxModelParam[] {
  const params: ArxModelParam[] = [];
  if (!c.match('lparen')) return params;
  while (c.peek().kind !== 'rparen' && c.peek().kind !== 'eof') {
    const pTok = c.expect('ident', 'Expected parameter name');
    if (!pTok) break;
    let typeAnnotation: string | undefined;
    if (c.match('colon')) {
      const tTok = c.peek();
      if (tTok.kind === 'ident') {
        typeAnnotation = c.next().value;
        if (c.match('lbracket')) {
          c.match('rbracket');
          typeAnnotation = `${typeAnnotation}[]`;
        }
      }
    }
    let defaultValue: ArxExpr | undefined;
    if (c.match('eq')) {
      defaultValue = parseArxExpr(c);
    }
    params.push({ name: pTok.value, typeAnnotation, defaultValue });
    c.match('comma');
  }
  c.expect('rparen', "Expected ')' after parameter list");
  return params;
}

function parseSuperArgList(c: ParserCursor): ArxExpr[] {
  const args: ArxExpr[] = [];
  if (!c.match('lparen')) return args;
  while (c.peek().kind !== 'rparen' && c.peek().kind !== 'eof') {
    args.push(parseArxExpr(c));
    c.match('comma');
  }
  c.expect('rparen', "Expected ')' after super arguments");
  return args;
}

function parseModelMethod(
  c: ParserCursor,
  isOverride: boolean,
  startLine: number,
  startCol: number,
  isStatic = false,
  isPrivate = false,
): ArxModelMethod | null {
  const nameTok = c.expect('ident', 'Expected method name');
  if (!nameTok) return null;
  const params = parseParamList(c);
  if (c.match('colon')) {
    if (c.peek().kind === 'ident') c.next();
  }
  if (c.match('fatArrow')) {
    const returnExpr = parseArxExpr(c);
    return {
      name: nameTok.value,
      params,
      override: isOverride || undefined,
      isStatic: isStatic || undefined,
      isPrivate: isPrivate || undefined,
      returnExpr,
      line: startLine,
      column: startCol,
    };
  }
  const body = parseActionBlock(c);
  return {
    name: nameTok.value,
    params,
    override: isOverride || undefined,
    isStatic: isStatic || undefined,
    isPrivate: isPrivate || undefined,
    body,
    line: startLine,
    column: startCol,
  };
}

export function parseModelDecl(c: ParserCursor, keyword: 'model' | 'class'): ArxModelDecl | null {
  const startTok = c.next();
  const nameTok = c.expect('ident', `Expected ${keyword} name`);
  if (!nameTok) return null;

  const params = c.peek().kind === 'lparen' ? parseParamList(c) : [];

  let extendsName: string | undefined;
  let superArgs: ArxExpr[] | undefined;
  if (c.peek().kind === 'ident' && c.peek().value === 'extends') {
    c.next();
    const baseTok = c.expect('ident', 'Expected parent model/class name after extends');
    if (baseTok) {
      extendsName = baseTok.value;
      if (c.peek().kind === 'lparen') {
        superArgs = parseSuperArgList(c);
      }
    }
  }

  let implementsList: string[] | undefined;
  if (c.peek().kind === 'ident' && c.peek().value === 'implements') {
    c.next();
    implementsList = [];
    while (c.peek().kind === 'ident') {
      implementsList.push(c.next().value);
      if (!c.match('comma')) break;
    }
  }

  const fields: ArxModelField[] = [];
  const methods: ArxModelMethod[] = [];

  if (c.match('lbrace')) {
    while (c.peek().kind !== 'rbrace' && c.peek().kind !== 'eof') {
      let isStatic = false;
      let isPrivate = false;
      let isOverride = false;
      const startLine = c.peek().line;
      const startCol = c.peek().column;

      while (
        c.peek().kind === 'ident' &&
        (c.peek().value === 'static' || c.peek().value === 'private' || c.peek().value === 'override')
      ) {
        const mod = c.next().value;
        if (mod === 'static') isStatic = true;
        if (mod === 'private') isPrivate = true;
        if (mod === 'override') isOverride = true;
      }

      const tok = c.peek();
      if (tok.kind === 'ident' && tok.value === 'fn') {
        c.next();
        const method = parseModelMethod(c, isOverride, startLine, startCol, isStatic, isPrivate);
        if (method) methods.push(method);
        continue;
      }
      if (isOverride) {
        const method = parseModelMethod(c, true, startLine, startCol, isStatic, isPrivate);
        if (method) methods.push(method);
        continue;
      }

      if (tok.kind === 'directive' && tok.value === 'state') {
        c.next();
      }

      const fTok = c.peek();
      if (fTok.kind === 'ident') {
        c.next();
        let typeAnnotation: string | undefined;
        if (c.match('colon')) {
          if (c.peek().kind === 'ident') typeAnnotation = c.next().value;
        }
        if (c.match('eq')) {
          const initial = parseArxExpr(c);
          fields.push({
            name: fTok.value,
            typeAnnotation,
            isStatic: isStatic || undefined,
            isPrivate: isPrivate || undefined,
            initial,
            line: fTok.line,
            column: fTok.column,
          });
          c.match('comma');
          continue;
        }
        if (c.peek().kind === 'lparen') {
          const paramsShort = parseParamList(c);
          if (c.match('fatArrow')) {
            methods.push({
              name: fTok.value,
              params: paramsShort,
              isStatic: isStatic || undefined,
              isPrivate: isPrivate || undefined,
              returnExpr: parseArxExpr(c),
              line: fTok.line,
              column: fTok.column,
            });
          } else {
            methods.push({
              name: fTok.value,
              params: paramsShort,
              isStatic: isStatic || undefined,
              isPrivate: isPrivate || undefined,
              body: parseActionBlock(c),
              line: fTok.line,
              column: fTok.column,
            });
          }
          continue;
        }
      } else {
        c.next();
      }
    }
    c.expect('rbrace', `Expected '}' to close ${keyword} '${nameTok.value}'`);
  }

  return {
    kind: 'model',
    keyword,
    name: nameTok.value,
    params,
    extendsName,
    superArgs,
    implementsList,
    fields,
    methods,
    line: startTok.line,
    column: startTok.column,
  };
}
