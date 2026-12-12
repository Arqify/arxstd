import type { ArxExpr, ArxModelParam } from './types';

export interface ArxEnumDecl {
  kind: 'enum';
  name: string;
  members: Array<{ name: string; value?: string | number }>;
  line: number;
  column: number;
}

export interface ArxScriptFnDecl {
  kind: 'scriptFn';
  name: string;
  params: ArxModelParam[];
  restParam?: string;
  body: ArxScriptStmt[];
  returnExpr?: ArxExpr;
  line: number;
  column: number;
}

export type ArxScriptStmt =
  | {
      kind: 'varDecl';
      declKind: 'const';
      name: string;
      destructObj?: string[];
      destructObjRest?: string;
      destructArr?: string[];
      destructArrRest?: string;
      init: ArxExpr;
      line: number;
      column: number;
    }
  | {
      kind: 'assign';
      target: ArxExpr;
      op: '=' | '+=' | '-=' | '*=' | '/=' | '%=';
      value: ArxExpr;
      line: number;
      column: number;
    }
  | {
      kind: 'update';
      target: ArxExpr;
      op: '++' | '--';
      line: number;
      column: number;
    }
  | {
      kind: 'if';
      condition: ArxExpr;
      thenBody: ArxScriptStmt[];
      elseBody?: ArxScriptStmt[];
      line: number;
      column: number;
    }
  | {
      kind: 'switch';
      discriminant: ArxExpr;
      cases: Array<{ test: ArxExpr | null; body: ArxScriptStmt[] }>;
      line: number;
      column: number;
    }
  | {
      kind: 'while';
      condition: ArxExpr;
      body: ArxScriptStmt[];
      line: number;
      column: number;
    }
  | {
      kind: 'doWhile';
      body: ArxScriptStmt[];
      condition: ArxExpr;
      line: number;
      column: number;
    }
  | {
      kind: 'forClassic';
      init?: ArxScriptStmt;
      condition?: ArxExpr;
      update?: ArxScriptStmt;
      body: ArxScriptStmt[];
      line: number;
      column: number;
    }
  | {
      kind: 'forOf';
      varName: string;
      iterable: ArxExpr;
      body: ArxScriptStmt[];
      line: number;
      column: number;
    }
  | { kind: 'break'; line: number; column: number }
  | { kind: 'continue'; line: number; column: number }
  | { kind: 'return'; value?: ArxExpr; line: number; column: number }
  | { kind: 'throw'; value: ArxExpr; line: number; column: number }
  | {
      kind: 'try';
      tryBody: ArxScriptStmt[];
      catchParam?: string;
      catchBody?: ArxScriptStmt[];
      finallyBody?: ArxScriptStmt[];
      line: number;
      column: number;
    }
  | { kind: 'expr'; expr: ArxExpr; line: number; column: number }
  | ArxScriptFnDecl;
