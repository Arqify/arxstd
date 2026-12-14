import {
  invokeArrayMethod,
  invokeMathStaticMethod,
  invokeNumberMethod,
  invokeObjectStaticMethod,
  invokeStringMethod,
  readMathConstant,
} from './methodDispatch';
import {
  instantiateModel,
  invokeModelMethod,
  invokeModelStatic,
  isPrivateField,
  readModelStatic,
  type StdLogFn,
} from './modelRuntime';
import { parseArx } from './parser';
import {
  BLOCKED_KEYS,
  clampString,
  MAX_ARRAY_LENGTH,
  MAX_CALL_DEPTH,
  MAX_LOOP_ITERS,
} from './security';
import type { ArxDiagnostic, ArxExpr, ArxModelDecl, ArxScriptFnDecl, ArxScriptStmt } from './types';

export interface ArxOutputEntry {
  level: 'log' | 'warn' | 'error';
  values: unknown[];
  message: string;
}

export interface ArxRunResult {
  ok: boolean;
  diagnostics: ArxDiagnostic[];
  output: ArxOutputEntry[];
  state: Record<string, unknown>;
  error?: string;
}

interface ScopeFrame {
  vars: Map<string, unknown>;
  consts: Set<string>;
  parent: ScopeFrame | null;
}

interface ClosureValue {
  __arxClosure: true;
  params: Array<{ name: string; defaultValue?: ArxExpr }>;
  restParam?: string;
  body: ArxScriptStmt[];
  returnExpr?: ArxExpr;
  closureScope: ScopeFrame;
}

type FlowSignal =
  | { type: 'none' }
  | { type: 'break' }
  | { type: 'continue' }
  | { type: 'return'; value: unknown };

class ArxThrow {
  constructor(readonly value: unknown) {}
}

function formatVal(v: unknown): string {
  if (v === null) return 'null';
  if (v === undefined) return 'undefined';
  if (typeof v === 'string') return v;
  if (typeof v === 'object') {
    try { return JSON.stringify(v); } catch { return '[object]'; }
  }
  return String(v);
}

function isClosure(v: unknown): v is ClosureValue {
  return Boolean(v && typeof v === 'object' && (v as ClosureValue).__arxClosure === true);
}

function makeScope(parent: ScopeFrame | null = null): ScopeFrame {
  return { vars: new Map(), consts: new Set(), parent };
}

function findScope(scope: ScopeFrame | null, name: string): ScopeFrame | null {
  let cur = scope;
  while (cur) {
    if (cur.vars.has(name)) return cur;
    cur = cur.parent;
  }
  return null;
}

function applyCompound(op: string, cur: unknown, val: unknown): unknown {
  if (op === '=') return val;
  if (op === '+=') {
    return typeof cur === 'string' || typeof val === 'string'
      ? clampString(`${String(cur ?? '')}${String(val ?? '')}`)
      : Number(cur ?? 0) + Number(val ?? 0);
  }
  if (op === '-=') return Number(cur ?? 0) - Number(val ?? 0);
  if (op === '*=') return Number(cur ?? 0) * Number(val ?? 0);
  if (op === '/=') return Number(cur ?? 0) / Number(val ?? 0);
  if (op === '%=') return Number(cur ?? 0) % Number(val ?? 0);
  return val;
}

export function runArx(source: string): ArxRunResult {
  const { program, diagnostics } = parseArx(source);
  const errors = diagnostics.filter((d) => d.severity === 'error');
  if (errors.length > 0) {
    return { ok: false, diagnostics, output: [], state: {}, error: errors.map((e) => e.message).join('; ') };
  }

  const output: ArxOutputEntry[] = [];
  const onLog: StdLogFn = (level, values) => {
    output.push({ level, values, message: values.map(formatVal).join(' ') });
  };

  const models = new Map<string, ArxModelDecl>();
  for (const m of program.models) {
    if (!BLOCKED_KEYS.has(m.name)) models.set(m.name, m);
  }

  const enums = new Map<string, Record<string, string | number>>();
  for (const en of program.enums) {
    const obj: Record<string, string | number> = {};
    for (const m of en.members) {
      if (!BLOCKED_KEYS.has(m.name)) obj[m.name] = m.value !== undefined ? m.value : m.name;
    }
    enums.set(en.name, obj);
  }

  const stateStore = new Map<string, unknown>();
  const rootScope = makeScope(null);

  const readVar = (scope: ScopeFrame, name: string): unknown => {
    if (BLOCKED_KEYS.has(name)) return undefined;
    const frame = findScope(scope, name);
    if (frame) return frame.vars.get(name);
    if (enums.has(name)) return enums.get(name);
    return stateStore.get(name);
  };

  const writeVar = (scope: ScopeFrame, name: string, val: unknown): void => {
    if (BLOCKED_KEYS.has(name)) return;
    const frame = findScope(scope, name);
    if (frame) {
      if (frame.consts.has(name)) throw new ArxThrow(`TypeError: Cannot reassign constant '${name}'`);
      frame.vars.set(name, val);
      return;
    }
    stateStore.set(name, val);
  };

  const readProp = (obj: unknown, key: string): unknown => {
    if (BLOCKED_KEYS.has(key) || obj === null || obj === undefined) return undefined;
    if ((Array.isArray(obj) || typeof obj === 'string') && key === 'length') return obj.length;
    if (typeof obj === 'object') {
      const rec = obj as Record<string, unknown>;
      if (typeof rec.__model === 'string' && isPrivateField(rec.__model, key, models)) {
        throw new ArxThrow(`Error: Cannot access private field '${key}' on ${rec.__model}`);
      }
      return rec[key];
    }
    return undefined;
  };

  const registerFn = (fn: ArxScriptFnDecl, scope: ScopeFrame): void => {
    scope.vars.set(fn.name, {
      __arxClosure: true,
      params: fn.params.map((p) => ({ name: p.name, defaultValue: p.defaultValue })),
      restParam: fn.restParam,
      body: fn.body,
      returnExpr: fn.returnExpr,
      closureScope: scope,
    } satisfies ClosureValue);
  };

  for (const fn of program.functions) registerFn(fn, rootScope);

  const invokeClosure = (fn: ClosureValue, args: unknown[], depth: number): unknown => {
    if (depth >= MAX_CALL_DEPTH) throw new ArxThrow('RangeError: Maximum call stack exceeded');
    const nextDepth = depth + 1;
    const callScope = makeScope(fn.closureScope);
    fn.params.forEach((p, idx) => {
      callScope.vars.set(
        p.name,
        idx < args.length ? args[idx] : p.defaultValue ? evalExpr(p.defaultValue, callScope, nextDepth) : undefined,
      );
    });
    if (fn.restParam) callScope.vars.set(fn.restParam, args.slice(fn.params.length));
    if (fn.returnExpr) return evalExpr(fn.returnExpr, callScope, nextDepth);
    const sig = execBlock(fn.body, callScope, nextDepth);
    return sig.type === 'return' ? sig.value : undefined;
  };

  const invokeBuiltin = (name: string, args: unknown[]): { handled: boolean; value: unknown } => {
    if (name === 'std' || name === 'std.log' || name === 'print') { onLog('log', args); return { handled: true, value: undefined }; }
    if (name === 'std.warn') { onLog('warn', args); return { handled: true, value: undefined }; }
    if (name === 'std.error') { onLog('error', args); return { handled: true, value: undefined }; }
    if (name === 'std.clear') { output.length = 0; return { handled: true, value: undefined }; }
    if (name === 'upper') return { handled: true, value: String(args[0] ?? '').toUpperCase() };
    if (name === 'lower') return { handled: true, value: String(args[0] ?? '').toLowerCase() };
    if (name === 'trim') return { handled: true, value: String(args[0] ?? '').trim() };
    if (name === 'round') return { handled: true, value: Math.round(Number(args[0] ?? 0)) };
    if (name === 'abs') return { handled: true, value: Math.abs(Number(args[0] ?? 0)) };
    return { handled: false, value: undefined };
  };

  const interpolateScriptString = (raw: string, scope: ScopeFrame, depth: number): string => {
    if (!raw.includes('${')) return raw;
    let out = '';
    let idx = 0;
    while (idx < raw.length) {
      const start = raw.indexOf('${', idx);
      if (start === -1) {
        out += raw.slice(idx);
        break;
      }
      out += raw.slice(idx, start);
      let braceDepth = 1;
      let j = start + 2;
      while (j < raw.length && braceDepth > 0) {
        if (raw[j] === '{') braceDepth += 1;
        else if (raw[j] === '}') braceDepth -= 1;
        j += 1;
      }
      if (braceDepth !== 0) {
        out += raw.slice(start);
        break;
      }
      const innerSrc = raw.slice(start + 2, j - 1).trim();
      if (innerSrc) {
        const parsed = parseArx(innerSrc);
        const firstStmt = parsed.program.statements[0];
        if (firstStmt && firstStmt.kind === 'expr') {
          const evaluated = evalExpr(firstStmt.expr, scope, depth);
          out += formatVal(evaluated);
        }
      }
      idx = j;
    }
    return clampString(out);
  };

  const invokeMethod = (
    targetVal: unknown,
    identName: string | null,
    method: string,
    args: unknown[],
    scope: ScopeFrame,
    depth: number,
  ): unknown => {
    if (Array.isArray(targetVal)) {
      const res = invokeArrayMethod(
        targetVal,
        method,
        args,
        isClosure,
        (fnVal, callArgs) => invokeClosure(fnVal as ClosureValue, callArgs, depth + 1),
        identName ? (next) => writeVar(scope, identName, next) : undefined,
      );
      if (res.handled) return res.value;
    }
    if (typeof targetVal === 'string') {
      const res = invokeStringMethod(targetVal, method, args);
      if (res.handled) return res.value;
    }
    if (typeof targetVal === 'number') {
      const res = invokeNumberMethod(targetVal, method, args);
      if (res.handled) return res.value;
    }
    if (targetVal && typeof targetVal === 'object' && !Array.isArray(targetVal)) {
      const rec = targetVal as Record<string, unknown>;
      if (typeof rec.__model === 'string') {
        const res = invokeModelMethod(rec, method, args, models, onLog, {
          resolveExternal: (k) => readVar(scope, k),
        });
        if (res.mutated && identName) writeVar(scope, identName, res.updatedInstance);
        return res.value;
      }
    }
    return undefined;
  };

  const evalExpr = (expr: ArxExpr, scope: ScopeFrame, depth: number): unknown => {
    switch (expr.kind) {
      case 'literal':
        return expr.interp && typeof expr.value === 'string'
          ? interpolateScriptString(expr.value, scope, depth)
          : expr.value;
      case 'ident': return readVar(scope, expr.name);
      case 'member': {
        const head = expr.path[0];
        if (head === 'Math' && expr.path.length === 2) {
          return readMathConstant(expr.path[1]);
        }
        if (expr.path.length === 2 && models.has(head)) {
          const st = readModelStatic(head, expr.path[1], models, onLog);
          if (st.found) return st.value;
        }
        let cur = readVar(scope, head);
        for (let i = 1; i < expr.path.length; i += 1) cur = readProp(cur, expr.path[i]);
        return cur;
      }
      case 'optMember': {
        const obj = evalExpr(expr.object, scope, depth);
        return obj === null || obj === undefined ? undefined : readProp(obj, expr.property);
      }
      case 'index': {
        const obj = evalExpr(expr.object, scope, depth);
        const idx = evalExpr(expr.index, scope, depth);
        if (Array.isArray(obj) || typeof obj === 'string') return obj[Number(idx)];
        return obj && typeof obj === 'object' ? readProp(obj, String(idx)) : undefined;
      }
      case 'lambda':
        return {
          __arxClosure: true,
          params: expr.params.map((name) => ({ name })),
          body: expr.bodyStmts ?? [],
          returnExpr: expr.bodyStmts ? undefined : expr.body,
          closureScope: scope,
        } satisfies ClosureValue;
      case 'array': {
        const out: unknown[] = [];
        for (const item of expr.items) {
          if (item.kind === 'spread') {
            const sp = evalExpr(item.arg, scope, depth);
            if (Array.isArray(sp)) {
              for (const el of sp) {
                if (out.length >= MAX_ARRAY_LENGTH) throw new ArxThrow(`RangeError: Maximum array length (${MAX_ARRAY_LENGTH}) exceeded`);
                out.push(el);
              }
            }
          } else {
            if (out.length >= MAX_ARRAY_LENGTH) throw new ArxThrow(`RangeError: Maximum array length (${MAX_ARRAY_LENGTH}) exceeded`);
            out.push(evalExpr(item, scope, depth));
          }
        }
        return out;
      }
      case 'object': {
        const out: Record<string, unknown> = {};
        for (const e of expr.entries) {
          if (e.spread) {
            const sp = evalExpr(e.value, scope, depth);
            if (sp && typeof sp === 'object' && !Array.isArray(sp)) {
              for (const [k, v] of Object.entries(sp as Record<string, unknown>)) {
                if (!BLOCKED_KEYS.has(k)) out[k] = v;
              }
            }
          } else if (!BLOCKED_KEYS.has(e.key)) {
            out[e.key] = evalExpr(e.value, scope, depth);
          }
        }
        return out;
      }
      case 'range': {
        const start = Math.floor(Number(evalExpr(expr.from, scope, depth) ?? 0));
        const end = Math.floor(Number(evalExpr(expr.to, scope, depth) ?? 0));
        const out: number[] = [];
        const step = start <= end ? 1 : -1;
        for (let n = start; step > 0 ? n <= end : n >= end; n += step) {
          if (out.length >= MAX_LOOP_ITERS) break;
          out.push(n);
        }
        return out;
      }
      case 'unary': {
        const v = evalExpr(expr.arg, scope, depth);
        return expr.op === '-' ? -Number(v ?? 0) : expr.op === '!' ? !v : v;
      }
      case 'ternary':
        return evalExpr(expr.condition, scope, depth) ? evalExpr(expr.consequent, scope, depth) : evalExpr(expr.alternate, scope, depth);
      case 'binary': {
        if (expr.op === '|>') {
          const piped = evalExpr(expr.left, scope, depth);
          if (expr.right.kind === 'call') {
            const restArgs = expr.right.args.map((a) => evalExpr(a.value, scope, depth));
            const allArgs = [piped, ...restArgs];
            const builtin = invokeBuiltin(expr.right.callee, allArgs);
            if (builtin.handled) return builtin.value;
            const fnVal = readVar(scope, expr.right.callee);
            if (isClosure(fnVal)) return invokeClosure(fnVal, allArgs, depth);
            return undefined;
          }
          if (expr.right.kind === 'ident') {
            const builtin = invokeBuiltin(expr.right.name, [piped]);
            if (builtin.handled) return builtin.value;
          }
          const targetFn = evalExpr(expr.right, scope, depth);
          if (isClosure(targetFn)) return invokeClosure(targetFn, [piped], depth);
          return undefined;
        }
        if (expr.op === '&&') { const l = evalExpr(expr.left, scope, depth); return l ? evalExpr(expr.right, scope, depth) : l; }
        if (expr.op === '||') { const l = evalExpr(expr.left, scope, depth); return l ? l : evalExpr(expr.right, scope, depth); }
        if (expr.op === '??') { const l = evalExpr(expr.left, scope, depth); return l !== null && l !== undefined ? l : evalExpr(expr.right, scope, depth); }
        const l = evalExpr(expr.left, scope, depth);
        const r = evalExpr(expr.right, scope, depth);
        switch (expr.op) {
          case '+': return typeof l === 'string' || typeof r === 'string' ? clampString(`${String(l ?? '')}${String(r ?? '')}`) : Number(l ?? 0) + Number(r ?? 0);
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
          default: return undefined;
        }
      }
      case 'call': {
        const args = expr.args.map((a) => evalExpr(a.value, scope, depth));
        if (expr.targetExpr && expr.methodName) {
          if (expr.targetExpr.kind === 'ident' && expr.targetExpr.name === 'std') {
            const stdBuiltin = invokeBuiltin(`std.${expr.methodName}`, args);
            if (stdBuiltin.handled) return stdBuiltin.value;
          }
          if (expr.targetExpr.kind === 'ident' && expr.targetExpr.name === 'Object') {
            const objRes = invokeObjectStaticMethod(expr.methodName, args);
            if (objRes.handled) return objRes.value;
          }
          if (expr.targetExpr.kind === 'ident' && expr.targetExpr.name === 'Math') {
            const mathRes = invokeMathStaticMethod(expr.methodName, args);
            if (mathRes.handled) return mathRes.value;
          }
          if (expr.targetExpr.kind === 'ident' && models.has(expr.targetExpr.name)) {
            const st = invokeModelStatic(expr.targetExpr.name, expr.methodName, args, models, onLog);
            if (st.found) return st.value;
          }
          const targetVal = evalExpr(expr.targetExpr, scope, depth);
          return invokeMethod(targetVal, expr.targetExpr.kind === 'ident' ? expr.targetExpr.name : null, expr.methodName, args, scope, depth);
        }
        const builtin = invokeBuiltin(expr.callee, args);
        if (builtin.handled) return builtin.value;
        if (models.has(expr.callee)) {
          return instantiateModel(expr.callee, args, models, onLog, (k) => readVar(scope, k));
        }
        const maybeFn = readVar(scope, expr.callee);
        if (isClosure(maybeFn)) return invokeClosure(maybeFn, args, depth);
        return undefined;
      }
      default:
        return undefined;
    }
  };

  const assignTarget = (
    target: ArxExpr,
    op: string,
    val: unknown,
    scope: ScopeFrame,
    depth: number,
    allowConstMutation = false,
  ): void => {
    if (target.kind === 'ident') {
      const next = applyCompound(op, readVar(scope, target.name), val);
      if (allowConstMutation) {
        const frame = findScope(scope, target.name);
        if (frame) frame.vars.set(target.name, next);
        else stateStore.set(target.name, next);
      } else {
        writeVar(scope, target.name, next);
      }
      return;
    }
    if (target.kind === 'index') {
      const container = evalExpr(target.object, scope, depth);
      const idx = evalExpr(target.index, scope, depth);
      if (Array.isArray(container)) {
        const copy = [...container];
        copy[Number(idx)] = applyCompound(op, copy[Number(idx)], val);
        assignTarget(target.object, '=', copy, scope, depth, true);
      } else if (container && typeof container === 'object' && !BLOCKED_KEYS.has(String(idx))) {
        const copy = { ...(container as Record<string, unknown>) };
        copy[String(idx)] = applyCompound(op, copy[String(idx)], val);
        assignTarget(target.object, '=', copy, scope, depth, true);
      }
      return;
    }
    if (target.kind === 'optMember') {
      const container = evalExpr(target.object, scope, depth);
      const prop = target.property;
      if (container && typeof container === 'object' && !Array.isArray(container) && !BLOCKED_KEYS.has(prop)) {
        const rec = container as Record<string, unknown>;
        if (typeof rec.__model === 'string' && isPrivateField(rec.__model, prop, models)) {
          throw new ArxThrow(`Error: Cannot mutate private field '${prop}' on ${rec.__model}`);
        }
        assignTarget(target.object, '=', { ...rec, [prop]: applyCompound(op, rec[prop], val) }, scope, depth, true);
      }
      return;
    }
    if (target.kind === 'member' && target.path.length >= 2) {
      const parentPath = target.path.slice(0, -1);
      const prop = target.path[target.path.length - 1];
      const parentExpr: ArxExpr =
        parentPath.length === 1
          ? { kind: 'ident', name: parentPath[0] }
          : { kind: 'member', path: parentPath };
      const obj = evalExpr(parentExpr, scope, depth);
      if (obj && typeof obj === 'object' && !Array.isArray(obj) && !BLOCKED_KEYS.has(prop)) {
        const rec = obj as Record<string, unknown>;
        if (typeof rec.__model === 'string' && isPrivateField(rec.__model, prop, models)) {
          throw new ArxThrow(`Error: Cannot mutate private field '${prop}' on ${rec.__model}`);
        }
        assignTarget(parentExpr, '=', { ...rec, [prop]: applyCompound(op, rec[prop], val) }, scope, depth, true);
      }
    }
  };

  const execStmt = (stmt: ArxScriptStmt, scope: ScopeFrame, depth: number): FlowSignal => {
    switch (stmt.kind) {
      case 'scriptFn': registerFn(stmt, scope); return { type: 'none' };
      case 'varDecl': {
        const val = evalExpr(stmt.init, scope, depth);
        const bind = (n: string, v: unknown) => {
          if (!n || BLOCKED_KEYS.has(n)) return;
          scope.vars.set(n, v);
          scope.consts.add(n);
        };
        if (stmt.destructObj && val && typeof val === 'object') {
          const picked = new Set<string>();
          for (const k of stmt.destructObj) {
            picked.add(k);
            bind(k, readProp(val, k));
          }
          if (stmt.destructObjRest) {
            const restObj: Record<string, unknown> = {};
            for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
              if (!picked.has(k) && !BLOCKED_KEYS.has(k) && k !== '__model') restObj[k] = v;
            }
            bind(stmt.destructObjRest, restObj);
          }
        } else if (stmt.destructArr && Array.isArray(val)) {
          stmt.destructArr.forEach((k, i) => bind(k, val[i]));
          if (stmt.destructArrRest) bind(stmt.destructArrRest, val.slice(stmt.destructArr.length));
        } else {
          bind(stmt.name, val);
        }
        return { type: 'none' };
      }
      case 'assign': assignTarget(stmt.target, stmt.op, evalExpr(stmt.value, scope, depth), scope, depth); return { type: 'none' };
      case 'update': assignTarget(stmt.target, stmt.op === '++' ? '+=' : '-=', 1, scope, depth); return { type: 'none' };
      case 'expr': evalExpr(stmt.expr, scope, depth); return { type: 'none' };
      case 'break': return { type: 'break' };
      case 'continue': return { type: 'continue' };
      case 'return': return { type: 'return', value: stmt.value ? evalExpr(stmt.value, scope, depth) : undefined };
      case 'throw': throw new ArxThrow(evalExpr(stmt.value, scope, depth));
      case 'if': {
        const branch = evalExpr(stmt.condition, scope, depth) ? stmt.thenBody : stmt.elseBody;
        return branch ? execBlock(branch, makeScope(scope), depth) : { type: 'none' };
      }
      case 'switch': {
        const disc = evalExpr(stmt.discriminant, scope, depth);
        let matched = false;
        let defIdx = -1;
        for (let i = 0; i < stmt.cases.length; i += 1) {
          if (stmt.cases[i].test === null) { defIdx = i; continue; }
          if (!matched && evalExpr(stmt.cases[i].test!, scope, depth) === disc) matched = true;
          if (matched) {
            const sig = execBlock(stmt.cases[i].body, makeScope(scope), depth);
            if (sig.type === 'break') return { type: 'none' };
            if (sig.type !== 'none') return sig;
          }
        }
        if (!matched && defIdx >= 0) {
          const sig = execBlock(stmt.cases[defIdx].body, makeScope(scope), depth);
          return sig.type === 'break' ? { type: 'none' } : sig;
        }
        return { type: 'none' };
      }
      case 'while': {
        let iters = 0;
        while (evalExpr(stmt.condition, scope, depth)) {
          if (++iters > MAX_LOOP_ITERS) throw new ArxThrow('Error: Loop iteration limit exceeded (2000)');
          const sig = execBlock(stmt.body, makeScope(scope), depth);
          if (sig.type === 'break') break;
          if (sig.type === 'return') return sig;
        }
        return { type: 'none' };
      }
      case 'doWhile': {
        let iters = 0;
        do {
          if (++iters > MAX_LOOP_ITERS) throw new ArxThrow('Error: Loop iteration limit exceeded (2000)');
          const sig = execBlock(stmt.body, makeScope(scope), depth);
          if (sig.type === 'break') break;
          if (sig.type === 'return') return sig;
        } while (evalExpr(stmt.condition, scope, depth));
        return { type: 'none' };
      }
      case 'forClassic': {
        const loopScope = makeScope(scope);
        if (stmt.init) execStmt(stmt.init, loopScope, depth);
        let iters = 0;
        while (!stmt.condition || evalExpr(stmt.condition, loopScope, depth)) {
          if (++iters > MAX_LOOP_ITERS) throw new ArxThrow('Error: Loop iteration limit exceeded (2000)');
          const sig = execBlock(stmt.body, makeScope(loopScope), depth);
          if (sig.type === 'break') break;
          if (sig.type === 'return') return sig;
          if (stmt.update) execStmt(stmt.update, loopScope, depth);
        }
        return { type: 'none' };
      }
      case 'forOf': {
        const list = evalExpr(stmt.iterable, scope, depth);
        const items = Array.isArray(list) ? list : typeof list === 'string' ? [...list] : [];
        let iters = 0;
        for (const item of items) {
          if (++iters > MAX_LOOP_ITERS) throw new ArxThrow('Error: Loop iteration limit exceeded (2000)');
          const iterScope = makeScope(scope);
          iterScope.vars.set(stmt.varName, item);
          const sig = execBlock(stmt.body, iterScope, depth);
          if (sig.type === 'break') break;
          if (sig.type === 'return') return sig;
        }
        return { type: 'none' };
      }
      case 'try': {
        let sig: FlowSignal = { type: 'none' };
        try {
          sig = execBlock(stmt.tryBody, makeScope(scope), depth);
        } catch (err) {
          if (stmt.catchBody) {
            const catchScope = makeScope(scope);
            if (stmt.catchParam) catchScope.vars.set(stmt.catchParam, err instanceof ArxThrow ? err.value : String(err));
            sig = execBlock(stmt.catchBody, catchScope, depth);
          } else {
            throw err;
          }
        } finally {
          if (stmt.finallyBody) execBlock(stmt.finallyBody, makeScope(scope), depth);
        }
        return sig;
      }
    }
  };

  const execBlock = (list: ArxScriptStmt[], scope: ScopeFrame, depth: number): FlowSignal => {
    for (const s of list) {
      const sig = execStmt(s, scope, depth);
      if (sig.type !== 'none') return sig;
    }
    return { type: 'none' };
  };

  try {
    for (const st of program.states) {
      stateStore.set(st.name, evalExpr(st.initial, rootScope, 0));
    }
    execBlock(program.statements, rootScope, 0);
    return { ok: true, diagnostics, output, state: Object.fromEntries(stateStore.entries()) };
  } catch (err) {
    const msg = err instanceof ArxThrow ? String(err.value) : String(err);
    onLog('error', [msg]);
    return { ok: false, diagnostics, output, state: Object.fromEntries(stateStore.entries()), error: msg };
  }
}
