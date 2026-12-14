import type { ArxEnumDecl, ArxScriptFnDecl, ArxScriptStmt } from './scriptTypes';

export type { ArxEnumDecl, ArxScriptFnDecl, ArxScriptStmt };

export type ArxTokenKind =
  | 'ident'
  | 'directive'
  | 'string'
  | 'number'
  | 'color'
  | 'lbrace'
  | 'rbrace'
  | 'lparen'
  | 'rparen'
  | 'lbracket'
  | 'rbracket'
  | 'comma'
  | 'colon'
  | 'dot'
  | 'arrow'
  | 'fatArrow'
  | 'pipeArrow'
  | 'range'
  | 'eq'
  | 'eqStrict'
  | 'neq'
  | 'neqStrict'
  | 'lte'
  | 'gte'
  | 'lt'
  | 'gt'
  | 'plusEq'
  | 'minusEq'
  | 'starEq'
  | 'slashEq'
  | 'percentEq'
  | 'plusPlus'
  | 'minusMinus'
  | 'starStar'
  | 'nullish'
  | 'optChain'
  | 'spread'
  | 'plus'
  | 'minus'
  | 'star'
  | 'slash'
  | 'percent'
  | 'bang'
  | 'question'
  | 'and'
  | 'or'
  | 'eof';

export interface ArxToken {
  kind: ArxTokenKind;
  value: string;
  unit?: string;
  line: number;
  column: number;
}

export interface ArxDiagnostic {
  severity: 'error' | 'warning';
  code: string;
  message: string;
  line: number;
  column: number;
  hint?: string;
}

export type ArxExpr =
  | { kind: 'literal'; value: string | number | boolean | null; interp?: boolean }
  | { kind: 'ident'; name: string }
  | { kind: 'member'; path: string[] }
  | { kind: 'optMember'; object: ArxExpr; property: string }
  | { kind: 'index'; object: ArxExpr; index: ArxExpr }
  | { kind: 'spread'; arg: ArxExpr }
  | { kind: 'lambda'; params: string[]; body: ArxExpr; bodyStmts?: ArxScriptStmt[] }
  | { kind: 'binary'; op: string; left: ArxExpr; right: ArxExpr }
  | { kind: 'unary'; op: string; arg: ArxExpr }
  | { kind: 'call'; callee: string; targetExpr?: ArxExpr; methodName?: string; args: ArxArg[] }
  | { kind: 'object'; entries: Array<{ key: string; value: ArxExpr; spread?: boolean }> }
  | { kind: 'array'; items: ArxExpr[] }
  | { kind: 'range'; from: ArxExpr; to: ArxExpr }
  | { kind: 'ternary'; condition: ArxExpr; consequent: ArxExpr; alternate: ArxExpr };

export interface ArxArg {
  name?: string;
  value: ArxExpr;
  line: number;
  column: number;
}

export interface ArxStateDecl {
  kind: 'state';
  name: string;
  typeAnnotation?: string;
  persist: boolean;
  initial: ArxExpr;
  line: number;
  column: number;
}

export interface ArxComputedDecl {
  kind: 'computed';
  name: string;
  fn: 'count' | 'sum' | 'filter';
  sourceKey: string;
  expr?: string;
  line: number;
  column: number;
}

export interface ArxWatchDecl {
  kind: 'watch';
  onMount: boolean;
  deps: string[];
  debounceMs: number;
  statements: ArxActionStmt[];
  line: number;
  column: number;
}

export interface ArxActionStmt {
  kind?: 'stmt' | 'if' | 'timer';
  target: string;
  op: 'assign' | 'toggle' | 'increment' | 'call' | 'fetch' | 'if' | 'timer';
  method?: string;
  args: ArxArg[];
  value?: ArxExpr;
  condition?: ArxExpr;
  thenBranch?: ArxActionStmt[];
  elseBranch?: ArxActionStmt[];
  timerMode?: 'timeout' | 'interval';
  delayMs?: number;
  timerId?: string;
  line: number;
  column: number;
}

export interface ArxTimerDecl {
  kind: 'timer';
  mode: 'interval' | 'timeout';
  delayMs: number;
  name?: string;
  statements: ArxActionStmt[];
  line: number;
  column: number;
}

export interface ArxImportDecl {
  kind: 'import';
  names: string[];
  from: string;
  line: number;
  column: number;
}

export interface ArxFunctionDecl {
  kind: 'fn';
  name: string;
  params: string[];
  body: ArxActionStmt[];
  line: number;
  column: number;
}

export interface ArxAnimPipe {
  kind: 'animate' | 'effect';
  name?: string;
  fromMs: number;
  toMs: number;
  easing?: string;
  tracks: Array<{ prop: string; from: number; to: number }>;
  params: Record<string, string | number | boolean>;
  line: number;
  column: number;
}

export type ArxNode =
  | ArxElementNode
  | ArxForNode
  | ArxIfNode
  | ArxTernaryNode
  | ArxUseNode
  | ArxSceneNode
  | ArxAudioNode;

export interface ArxElementNode {
  kind: 'element';
  tag: string;
  args: ArxArg[];
  pipes: ArxAnimPipe[];
  children: ArxNode[];
  line: number;
  column: number;
}

export interface ArxForNode {
  kind: 'for';
  itemAlias: string;
  indexAlias?: string;
  keyField?: string;
  sourceKey: string;
  children: ArxNode[];
  line: number;
  column: number;
}

export interface ArxTernaryNode {
  kind: 'ternary';
  left: string;
  op: '==' | '!=' | '>' | '<' | '>=' | '<=';
  right: string | number | boolean;
  thenChildren: ArxNode[];
  elseChildren: ArxNode[];
  line: number;
  column: number;
}

export interface ArxIfNode {
  kind: 'if';
  left: string;
  op: '==' | '!=' | '>' | '<' | '>=' | '<=';
  right: string | number | boolean;
  children: ArxNode[];
  line: number;
  column: number;
}

export interface ArxUseNode {
  kind: 'use';
  componentName: string;
  line: number;
  column: number;
}

export interface ArxSceneNode {
  kind: 'scene';
  fromMs: number;
  toMs: number;
  args: ArxArg[];
  children: ArxNode[];
  line: number;
  column: number;
}

export interface ArxAudioNode {
  kind: 'audio';
  args: ArxArg[];
  line: number;
  column: number;
}

export interface ArxComponentDecl {
  kind: 'component';
  name: string;
  params?: string[];
  children: ArxNode[];
  line: number;
  column: number;
}

export interface ArxPageDecl {
  kind: 'page';
  slug: string;
  name?: string;
  args?: ArxArg[];
  children: ArxNode[];
  line: number;
  column: number;
}

export interface ArxModelParam {
  name: string;
  typeAnnotation?: string;
  defaultValue?: ArxExpr;
}

export interface ArxModelField {
  name: string;
  typeAnnotation?: string;
  isStatic?: boolean;
  isPrivate?: boolean;
  initial: ArxExpr;
  line: number;
  column: number;
}

export interface ArxModelMethod {
  name: string;
  params: ArxModelParam[];
  override?: boolean;
  isStatic?: boolean;
  isPrivate?: boolean;
  returnExpr?: ArxExpr;
  body?: ArxActionStmt[];
  line: number;
  column: number;
}

export interface ArxModelDecl {
  kind: 'model';
  keyword: 'model' | 'class';
  name: string;
  params: ArxModelParam[];
  extendsName?: string;
  superArgs?: ArxExpr[];
  implementsList?: string[];
  fields: ArxModelField[];
  methods: ArxModelMethod[];
  line: number;
  column: number;
}

export interface ArxProgram {
  mode: 'website' | 'design' | 'motion';
  title: string;
  videoWidth: number;
  videoHeight: number;
  fps: number;
  durationMs: number;
  states: ArxStateDecl[];
  computeds: ArxComputedDecl[];
  watches: ArxWatchDecl[];
  timers?: ArxTimerDecl[];
  topLevelActions?: ArxActionStmt[];
  scriptStmts?: ArxScriptStmt[];
  scriptFunctions?: ArxScriptFnDecl[];
  enums?: ArxEnumDecl[];
  imports: ArxImportDecl[];
  models?: ArxModelDecl[];
  functions: ArxFunctionDecl[];
  components: ArxComponentDecl[];
  pages: ArxPageDecl[];
  scenes: ArxSceneNode[];
  audios: ArxAudioNode[];
  tokens?: Record<string, string>;
}
