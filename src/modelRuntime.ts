import { BLOCKED_KEYS, MAX_CALL_DEPTH, MAX_INHERITANCE_DEPTH } from './security';
import type { ArxActionStmt, ArxExpr, ArxModelDecl, ArxModelMethod } from './types';

export type StdLogFn = (level: 'log' | 'warn' | 'error', values: unknown[]) => void;

interface ModelEvalCtx {
  instance: Record<string, unknown>;
  locals: Record<string, unknown>;
  currentModel: ArxModelDecl | null;
  models: Map<string, ArxModelDecl>;
  resolveExternal?: (path: string) => unknown;
  onLog: StdLogFn;
  depth: number;
}

function readPath(obj: unknown, parts: string[]): unknown {
  let cur: unknown = obj;
  for (const part of parts) {
    if (BLOCKED_KEYS.has(part) || cur === null || cur === undefined || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur;
}

function resolveIdent(name: string, ctx: ModelEvalCtx): unknown {
  if (BLOCKED_KEYS.has(name)) return undefined;
  if (name === 'this') return ctx.instance;
  if (Object.prototype.hasOwnProperty.call(ctx.locals, name)) return ctx.locals[name];
  if (Object.prototype.hasOwnProperty.call(ctx.instance, name)) return ctx.instance[name];
  return ctx.resolveExternal?.(name);
}

function evalSimpleToken(token: string, ctx: ModelEvalCtx): unknown {
  if ((token.startsWith('"') && token.endsWith('"')) || (token.startsWith("'") && token.endsWith("'"))) {
    return token.slice(1, -1);
  }
  if (token === 'true') return true;
  if (token === 'false') return false;
  if (token === 'null') return null;
  if (/^-?\d+(?:\.\d+)?$/.test(token)) return Number(token);
  if (token.includes('.')) {
    const parts = token.split('.');
    if (parts[0] === 'this') return readPath(ctx.instance, parts.slice(1));
    return readPath(resolveIdent(parts[0], ctx), parts.slice(1));
  }
  return resolveIdent(token, ctx);
}

function interpolateTemplate(raw: string, ctx: ModelEvalCtx): string {
  if (!raw.includes('${')) return raw;
  return raw.replace(/\$\{([^{}]+)\}/g, (match, inner: string) => {
    const trimmed = inner.trim();
    if (!trimmed) return '';
    const callMatch = /^([a-zA-Z_][a-zA-Z0-9_.]*)\(([\s\S]*)\)$/.exec(trimmed);
    if (callMatch) {
      const args = callMatch[2].trim()
        ? callMatch[2].split(',').map((a) => evalSimpleToken(a.trim(), ctx))
        : [];
      const val = invokeModelCall(callMatch[1], args, ctx);
      return val === undefined || val === null ? match : String(val);
    }
    const val = evalSimpleToken(trimmed, ctx);
    return val === undefined || val === null ? match : String(val);
  });
}

function evalBinary(op: string, l: unknown, r: unknown): unknown {
  switch (op) {
    case '+':
      return typeof l === 'string' || typeof r === 'string'
        ? `${String(l ?? '')}${String(r ?? '')}`
        : Number(l ?? 0) + Number(r ?? 0);
    case '-': return Number(l ?? 0) - Number(r ?? 0);
    case '*': return Number(l ?? 0) * Number(r ?? 0);
    case '/': return Number(l ?? 0) / Number(r ?? 0);
    case '%': return Number(l ?? 0) % Number(r ?? 0);
    case '**': return Math.pow(Number(l ?? 0), Number(r ?? 0));
    case '==': return l == r;
    case '===': return l === r;
    case '!=': return l != r;
    case '!==': return l !== r;
    case '>': return Number(l) > Number(r);
    case '<': return Number(l) < Number(r);
    case '>=': return Number(l) >= Number(r);
    case '<=': return Number(l) <= Number(r);
    case '&&': return Boolean(l) && Boolean(r);
    case '||': return Boolean(l) || Boolean(r);
    default: return null;
  }
}

function invokeModelCall(callee: string, args: unknown[], ctx: ModelEvalCtx): unknown {
  if (ctx.depth >= MAX_CALL_DEPTH) {
    throw new RangeError('Maximum call stack exceeded');
  }
  if (callee === 'std' || callee === 'std.log' || callee === 'print') {
    ctx.onLog('log', args);
    return undefined;
  }
  if (callee === 'std.warn') {
    ctx.onLog('warn', args);
    return undefined;
  }
  if (callee === 'std.error') {
    ctx.onLog('error', args);
    return undefined;
  }
  if (callee.startsWith('super.')) {
    const parentName = ctx.currentModel?.extendsName;
    if (!parentName) return undefined;
    const res = invokeModelMethod(ctx.instance, callee.slice(6), args, ctx.models, ctx.onLog, {
      startModelName: parentName,
      resolveExternal: ctx.resolveExternal,
      depth: ctx.depth + 1,
    });
    if (res.mutated) Object.assign(ctx.instance, res.updatedInstance);
    return res.value;
  }
  if (callee.startsWith('this.')) {
    const res = invokeModelMethod(ctx.instance, callee.slice(5), args, ctx.models, ctx.onLog, {
      resolveExternal: ctx.resolveExternal,
      depth: ctx.depth + 1,
    });
    if (res.mutated) Object.assign(ctx.instance, res.updatedInstance);
    return res.value;
  }
  if (ctx.models.has(callee)) {
    return instantiateModel(callee, args, ctx.models, ctx.onLog, ctx.resolveExternal, ctx.depth + 1);
  }
  return undefined;
}

function evalModelExpr(expr: ArxExpr, ctx: ModelEvalCtx): unknown {
  switch (expr.kind) {
    case 'literal':
      return typeof expr.value === 'string' ? interpolateTemplate(expr.value, ctx) : expr.value;
    case 'ident':
      return resolveIdent(expr.name, ctx);
    case 'member': {
      if (expr.path[0] === 'this') return readPath(ctx.instance, expr.path.slice(1));
      if (expr.path.length === 2 && ctx.models.has(expr.path[0])) {
        const st = readModelStatic(expr.path[0], expr.path[1], ctx.models, ctx.onLog);
        if (st.found) return st.value;
      }
      return readPath(resolveIdent(expr.path[0], ctx), expr.path.slice(1));
    }
    case 'unary': {
      const inner = evalModelExpr(expr.arg, ctx);
      if (expr.op === '-') return -Number(inner ?? 0);
      if (expr.op === '!') return !inner;
      return inner;
    }
    case 'binary':
      return evalBinary(expr.op, evalModelExpr(expr.left, ctx), evalModelExpr(expr.right, ctx));
    case 'ternary':
      return evalModelExpr(expr.condition, ctx)
        ? evalModelExpr(expr.consequent, ctx)
        : evalModelExpr(expr.alternate, ctx);
    case 'array':
      return expr.items.map((i) => evalModelExpr(i, ctx));
    case 'object': {
      const out: Record<string, unknown> = {};
      for (const e of expr.entries) {
        if (!BLOCKED_KEYS.has(e.key)) out[e.key] = evalModelExpr(e.value, ctx);
      }
      return out;
    }
    case 'call':
      return invokeModelCall(expr.callee, expr.args.map((a) => evalModelExpr(a.value, ctx)), ctx);
    default:
      return null;
  }
}

function findMethod(
  startModelName: string,
  methodName: string,
  models: Map<string, ArxModelDecl>,
): { method: ArxModelMethod; owner: ArxModelDecl } | null {
  let cursor: string | undefined = startModelName;
  let hops = 0;
  while (cursor && hops < MAX_INHERITANCE_DEPTH) {
    const decl = models.get(cursor);
    if (!decl) return null;
    const found = decl.methods.find((m) => !m.isStatic && m.name === methodName);
    if (found) return { method: found, owner: decl };
    cursor = decl.extendsName;
    hops += 1;
  }
  return null;
}

function assignField(target: string, val: unknown, ctx: ModelEvalCtx): boolean {
  const clean = target.startsWith('this.') ? target.slice(5) : target;
  if (!clean || BLOCKED_KEYS.has(clean)) return false;
  if (Object.prototype.hasOwnProperty.call(ctx.instance, clean) || target.startsWith('this.')) {
    ctx.instance[clean] = val;
    return true;
  }
  ctx.locals[clean] = val;
  return false;
}

function execMethodStmts(
  stmts: ArxActionStmt[],
  ctx: ModelEvalCtx,
): { returned: boolean; returnValue: unknown; mutated: boolean } {
  let mutated = false;
  for (const stmt of stmts) {
    if (stmt.op === 'if') {
      const passed = stmt.condition ? Boolean(evalModelExpr(stmt.condition, ctx)) : false;
      const res = execMethodStmts(passed ? stmt.thenBranch ?? [] : stmt.elseBranch ?? [], ctx);
      if (res.mutated) mutated = true;
      if (res.returned) return { returned: true, returnValue: res.returnValue, mutated };
      continue;
    }
    if (stmt.target === '__return' && stmt.op === 'assign') {
      return { returned: true, returnValue: stmt.value ? evalModelExpr(stmt.value, ctx) : undefined, mutated };
    }
    if (stmt.op === 'assign') {
      if (assignField(stmt.target, stmt.value ? evalModelExpr(stmt.value, ctx) : null, ctx)) mutated = true;
      continue;
    }
    if (stmt.op === 'increment') {
      const delta = stmt.value ? Number(evalModelExpr(stmt.value, ctx) ?? 1) : 1;
      const clean = stmt.target.startsWith('this.') ? stmt.target.slice(5) : stmt.target;
      const cur = Number(resolveIdent(clean, ctx) ?? 0);
      if (assignField(stmt.target, Number((cur + delta).toFixed(4)), ctx)) mutated = true;
      continue;
    }
    if (stmt.op === 'call') {
      const callee = stmt.method && stmt.method !== stmt.target ? `${stmt.target}.${stmt.method}` : stmt.target;
      invokeModelCall(callee, stmt.args.map((a) => evalModelExpr(a.value, ctx)), ctx);
    }
  }
  return { returned: false, returnValue: undefined, mutated };
}

export function isPrivateField(modelName: string, fieldName: string, models: Map<string, ArxModelDecl>): boolean {
  let cursor: string | undefined = modelName;
  let hops = 0;
  while (cursor && hops < MAX_INHERITANCE_DEPTH) {
    const decl = models.get(cursor);
    if (!decl) return false;
    if (decl.fields.some((f) => f.name === fieldName && f.isPrivate)) return true;
    cursor = decl.extendsName;
    hops += 1;
  }
  return false;
}

export function readModelStatic(
  modelName: string,
  prop: string,
  models: Map<string, ArxModelDecl>,
  onLog: StdLogFn,
): { found: boolean; value: unknown } {
  const decl = models.get(modelName);
  const field = decl?.fields.find((f) => f.isStatic && f.name === prop);
  if (!decl || !field) return { found: false, value: undefined };
  const ctx: ModelEvalCtx = { instance: {}, locals: {}, currentModel: decl, models, onLog, depth: 0 };
  return { found: true, value: evalModelExpr(field.initial, ctx) };
}

export function invokeModelStatic(
  modelName: string,
  methodName: string,
  args: unknown[],
  models: Map<string, ArxModelDecl>,
  onLog: StdLogFn,
): { found: boolean; value: unknown } {
  const decl = models.get(modelName);
  const method = decl?.methods.find((m) => m.isStatic && m.name === methodName);
  if (!decl || !method) return { found: false, value: undefined };
  const locals: Record<string, unknown> = {};
  const ctx: ModelEvalCtx = { instance: {}, locals, currentModel: decl, models, onLog, depth: 0 };
  method.params.forEach((p, i) => {
    locals[p.name] = i < args.length ? args[i] : p.defaultValue ? evalModelExpr(p.defaultValue, ctx) : null;
  });
  if (method.returnExpr) return { found: true, value: evalModelExpr(method.returnExpr, ctx) };
  return { found: true, value: execMethodStmts(method.body ?? [], ctx).returnValue };
}

export function instantiateModel(
  modelName: string,
  args: unknown[],
  models: Map<string, ArxModelDecl>,
  onLog: StdLogFn,
  resolveExternal?: (path: string) => unknown,
  depth = 0,
): Record<string, unknown> | null {
  if (depth >= MAX_INHERITANCE_DEPTH) return null;
  const decl = models.get(modelName);
  if (!decl) return null;

  const locals: Record<string, unknown> = {};
  const tmpCtx: ModelEvalCtx = { instance: {}, locals, currentModel: decl, models, resolveExternal, onLog, depth };
  decl.params.forEach((p, i) => {
    if (BLOCKED_KEYS.has(p.name)) return;
    locals[p.name] = i < args.length ? args[i] : p.defaultValue ? evalModelExpr(p.defaultValue, tmpCtx) : null;
  });

  let instance: Record<string, unknown> = {};
  if (decl.extendsName) {
    const superVals = (decl.superArgs ?? []).map((e) => evalModelExpr(e, tmpCtx));
    const parent = instantiateModel(decl.extendsName, superVals, models, onLog, resolveExternal, depth + 1);
    if (parent) instance = { ...parent };
  }
  for (const p of decl.params) {
    if (!BLOCKED_KEYS.has(p.name)) instance[p.name] = locals[p.name];
  }
  const fieldCtx: ModelEvalCtx = { instance, locals, currentModel: decl, models, resolveExternal, onLog, depth };
  for (const f of decl.fields) {
    if (!f.isStatic && !BLOCKED_KEYS.has(f.name)) instance[f.name] = evalModelExpr(f.initial, fieldCtx);
  }
  instance.__model = decl.name;
  return instance;
}

export function invokeModelMethod(
  instanceObj: Record<string, unknown>,
  methodName: string,
  args: unknown[],
  models: Map<string, ArxModelDecl>,
  onLog: StdLogFn,
  opts?: { startModelName?: string; resolveExternal?: (path: string) => unknown; depth?: number },
): { found: boolean; value: unknown; updatedInstance: Record<string, unknown>; mutated: boolean } {
  const startModel = opts?.startModelName ?? (typeof instanceObj.__model === 'string' ? instanceObj.__model : '');
  const resolved = startModel ? findMethod(startModel, methodName, models) : null;
  if (!resolved) return { found: false, value: undefined, updatedInstance: instanceObj, mutated: false };

  const draft: Record<string, unknown> = { ...instanceObj };
  const locals: Record<string, unknown> = {};
  const ctx: ModelEvalCtx = {
    instance: draft,
    locals,
    currentModel: resolved.owner,
    models,
    resolveExternal: opts?.resolveExternal,
    onLog,
    depth: opts?.depth ?? 0,
  };
  resolved.method.params.forEach((p, i) => {
    if (BLOCKED_KEYS.has(p.name)) return;
    locals[p.name] = i < args.length ? args[i] : p.defaultValue ? evalModelExpr(p.defaultValue, ctx) : null;
  });
  if (resolved.method.returnExpr) {
    return { found: true, value: evalModelExpr(resolved.method.returnExpr, ctx), updatedInstance: draft, mutated: false };
  }
  const res = execMethodStmts(resolved.method.body ?? [], ctx);
  return { found: true, value: res.returnValue, updatedInstance: draft, mutated: res.mutated };
}
