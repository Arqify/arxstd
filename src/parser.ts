import { parseArxExpr, type ParserCursor } from './exprParser';
import { tokenizeArx } from './lexer';
import { parseModelDecl } from './modelParser';
import { parseEnumDecl, parseScriptFnDecl, parseScriptStmt } from './scriptParser';
import { MAX_DIAGNOSTICS } from './security';
import type {
  ArxDiagnostic,
  ArxEnumDecl,
  ArxModelDecl,
  ArxScriptFnDecl,
  ArxScriptStmt,
  ArxStateDecl,
  ArxToken,
  ArxTokenKind,
} from './types';

export interface ArxStandardProgram {
  states: ArxStateDecl[];
  enums: ArxEnumDecl[];
  models: ArxModelDecl[];
  functions: ArxScriptFnDecl[];
  statements: ArxScriptStmt[];
}

class ArxStandardParser implements ParserCursor {
  private pos = 0;
  readonly diagnostics: ArxDiagnostic[] = [];

  constructor(private readonly tokens: ArxToken[]) {}

  peek(offset = 0): ArxToken {
    return this.tokens[this.pos + offset] ?? this.tokens[this.tokens.length - 1];
  }

  next(): ArxToken {
    const tok = this.peek();
    if (tok.kind !== 'eof') this.pos += 1;
    return tok;
  }

  match(kind: ArxTokenKind, value?: string): boolean {
    const tok = this.peek();
    if (tok.kind !== kind) return false;
    if (value !== undefined && tok.value !== value) return false;
    this.next();
    return true;
  }

  expect(kind: ArxTokenKind, message: string): ArxToken | null {
    const tok = this.peek();
    if (tok.kind === kind) return this.next();
    if (this.diagnostics.length < MAX_DIAGNOSTICS) {
      this.diagnostics.push({
        severity: 'error',
        code: 'unexpected_token',
        message: `${message} (got '${tok.value || tok.kind}').`,
        line: tok.line,
        column: tok.column,
      });
    }
    return null;
  }

  private parseStateDecl(): ArxStateDecl | null {
    const start = this.next();
    const nameTok = this.expect('ident', 'Expected variable name after @state');
    if (!nameTok) return null;
    let typeAnnotation: string | undefined;
    if (this.match('colon') && this.peek().kind === 'ident') {
      typeAnnotation = this.next().value;
      if (this.match('lbracket')) {
        this.match('rbracket');
        typeAnnotation = `${typeAnnotation}[]`;
      }
    }
    this.expect('eq', "Expected '=' in @state declaration");
    let persist = false;
    let initial = parseArxExpr(this);
    if (initial.kind === 'call' && initial.callee === 'saved' && initial.args[0]) {
      persist = true;
      initial = initial.args[0].value;
    }
    return {
      kind: 'state',
      name: nameTok.value,
      typeAnnotation,
      persist,
      initial,
      line: start.line,
      column: start.column,
    };
  }

  parse(): ArxStandardProgram {
    const program: ArxStandardProgram = {
      states: [],
      enums: [],
      models: [],
      functions: [],
      statements: [],
    };

    while (this.peek().kind !== 'eof') {
      const tok = this.peek();

      if (tok.kind === 'directive') {
        if (tok.value === 'state') {
          const st = this.parseStateDecl();
          if (st) program.states.push(st);
          continue;
        }
        if (tok.value === 'model') {
          const mdl = parseModelDecl(this, 'model');
          if (mdl) program.models.push(mdl);
          continue;
        }
      }

      if (tok.kind === 'ident') {
        if (tok.value === 'model' || tok.value === 'class') {
          const mdl = parseModelDecl(this, tok.value);
          if (mdl) program.models.push(mdl);
          continue;
        }
        if (tok.value === 'enum') {
          const en = parseEnumDecl(this);
          if (en) program.enums.push(en);
          continue;
        }
        if (tok.value === 'fn') {
          const fn = parseScriptFnDecl(this);
          if (fn) program.functions.push(fn);
          continue;
        }
      }

      const before = this.pos;
      const stmt = parseScriptStmt(this);
      if (stmt) {
        program.statements.push(stmt);
      } else if (this.pos === before) {
        this.next();
      }
    }

    return program;
  }
}

export function parseArx(source: string): {
  program: ArxStandardProgram;
  diagnostics: ArxDiagnostic[];
} {
  const { tokens, diagnostics: lexDiags } = tokenizeArx(source);
  const parser = new ArxStandardParser(tokens);
  const program = parser.parse();
  return {
    program,
    diagnostics: [...lexDiags, ...parser.diagnostics],
  };
}
