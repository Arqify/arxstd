import { BLOCKED_KEYS, clampString, MAX_ARRAY_LENGTH, MAX_REPEAT } from './security';

export type ClosureInvoker = (fnVal: unknown, args: unknown[]) => unknown;
export type IsClosureCheck = (val: unknown) => boolean;

export function invokeArrayMethod(
  arr: unknown[],
  method: string,
  args: unknown[],
  isClosure: IsClosureCheck,
  invokeClosure: ClosureInvoker,
  mutateTarget?: (next: unknown[]) => void,
): { handled: boolean; value: unknown } {
  switch (method) {
    case 'map':
      return {
        handled: true,
        value: isClosure(args[0]) ? arr.map((item, i) => invokeClosure(args[0], [item, i])) : [...arr],
      };
    case 'filter':
      return {
        handled: true,
        value: isClosure(args[0]) ? arr.filter((item, i) => Boolean(invokeClosure(args[0], [item, i]))) : [...arr],
      };
    case 'find':
      return {
        handled: true,
        value: isClosure(args[0]) ? arr.find((item, i) => Boolean(invokeClosure(args[0], [item, i]))) : undefined,
      };
    case 'findIndex':
      return {
        handled: true,
        value: isClosure(args[0]) ? arr.findIndex((item, i) => Boolean(invokeClosure(args[0], [item, i]))) : -1,
      };
    case 'some':
      return {
        handled: true,
        value: isClosure(args[0]) ? arr.some((item, i) => Boolean(invokeClosure(args[0], [item, i]))) : false,
      };
    case 'every':
      return {
        handled: true,
        value: isClosure(args[0]) ? arr.every((item, i) => Boolean(invokeClosure(args[0], [item, i]))) : true,
      };
    case 'forEach':
      if (isClosure(args[0])) arr.forEach((item, i) => invokeClosure(args[0], [item, i]));
      return { handled: true, value: undefined };
    case 'reduce': {
      if (!isClosure(args[0])) return { handled: true, value: undefined };
      let acc = args.length > 1 ? args[1] : arr[0];
      const start = args.length > 1 ? 0 : 1;
      for (let i = start; i < arr.length; i += 1) {
        acc = invokeClosure(args[0], [acc, arr[i], i]);
      }
      return { handled: true, value: acc };
    }
    case 'includes':
      return { handled: true, value: arr.includes(args[0]) };
    case 'indexOf':
      return { handled: true, value: arr.indexOf(args[0]) };
    case 'lastIndexOf':
      return { handled: true, value: arr.lastIndexOf(args[0]) };
    case 'at': {
      const idx = Math.trunc(Number(args[0] ?? 0));
      return { handled: true, value: idx < 0 ? arr[arr.length + idx] : arr[idx] };
    }
    case 'join':
      return { handled: true, value: clampString(arr.join(args[0] !== undefined ? String(args[0]) : ',')) };
    case 'slice':
      return {
        handled: true,
        value: arr.slice(Number(args[0] ?? 0), args[1] !== undefined ? Number(args[1]) : undefined),
      };
    case 'concat': {
      const out = [...arr];
      for (const a of args) {
        if (Array.isArray(a)) {
          for (const el of a) {
            if (out.length >= MAX_ARRAY_LENGTH) break;
            out.push(el);
          }
        } else if (out.length < MAX_ARRAY_LENGTH) {
          out.push(a);
        }
      }
      return { handled: true, value: out };
    }
    case 'flat': {
      const depth = Math.min(4, Math.max(0, Math.trunc(Number(args[0] ?? 1))));
      return { handled: true, value: arr.flat(depth) };
    }
    case 'reverse':
      return { handled: true, value: [...arr].reverse() };
    case 'sort': {
      const copy = [...arr];
      if (isClosure(args[0])) {
        copy.sort((a, b) => Number(invokeClosure(args[0], [a, b]) ?? 0));
      } else {
        copy.sort((a, b) =>
          typeof a === 'number' && typeof b === 'number'
            ? a - b
            : String(a ?? '').localeCompare(String(b ?? '')),
        );
      }
      return { handled: true, value: copy };
    }
    case 'push': {
      const next = [...arr, ...args];
      mutateTarget?.(next);
      return { handled: true, value: next.length };
    }
    case 'pop': {
      const copy = [...arr];
      const popped = copy.pop();
      mutateTarget?.(copy);
      return { handled: true, value: popped };
    }
    case 'shift': {
      const copy = [...arr];
      const shifted = copy.shift();
      mutateTarget?.(copy);
      return { handled: true, value: shifted };
    }
    case 'unshift': {
      const next = [...args, ...arr];
      mutateTarget?.(next);
      return { handled: true, value: next.length };
    }
    case 'splice': {
      const copy = [...arr];
      const start = Math.trunc(Number(args[0] ?? 0));
      const delCount = args.length > 1 ? Math.trunc(Number(args[1] ?? 0)) : copy.length - start;
      const removed = copy.splice(start, delCount, ...args.slice(2));
      mutateTarget?.(copy);
      return { handled: true, value: removed };
    }
    case 'fill': {
      const copy = [...arr];
      const start = args[1] !== undefined ? Math.trunc(Number(args[1])) : 0;
      const end = args[2] !== undefined ? Math.trunc(Number(args[2])) : copy.length;
      copy.fill(args[0], start, end);
      mutateTarget?.(copy);
      return { handled: true, value: copy };
    }
    default:
      return { handled: false, value: undefined };
  }
}

export function invokeStringMethod(str: string, method: string, args: unknown[]): { handled: boolean; value: unknown } {
  switch (method) {
    case 'toUpperCase':
    case 'upper':
      return { handled: true, value: str.toUpperCase() };
    case 'toLowerCase':
    case 'lower':
      return { handled: true, value: str.toLowerCase() };
    case 'trim':
      return { handled: true, value: str.trim() };
    case 'trimStart':
      return { handled: true, value: str.trimStart() };
    case 'trimEnd':
      return { handled: true, value: str.trimEnd() };
    case 'includes':
      return { handled: true, value: str.includes(String(args[0] ?? '')) };
    case 'startsWith':
      return { handled: true, value: str.startsWith(String(args[0] ?? '')) };
    case 'endsWith':
      return { handled: true, value: str.endsWith(String(args[0] ?? '')) };
    case 'indexOf':
      return { handled: true, value: str.indexOf(String(args[0] ?? '')) };
    case 'lastIndexOf':
      return { handled: true, value: str.lastIndexOf(String(args[0] ?? '')) };
    case 'charCodeAt':
      return { handled: true, value: str.charCodeAt(Math.trunc(Number(args[0] ?? 0))) };
    case 'concat':
      return { handled: true, value: str.concat(...args.map((a) => String(a ?? ''))) };
    case 'slice':
      return {
        handled: true,
        value: str.slice(Number(args[0] ?? 0), args[1] !== undefined ? Number(args[1]) : undefined),
      };
    case 'substring':
      return {
        handled: true,
        value: str.substring(Number(args[0] ?? 0), args[1] !== undefined ? Number(args[1]) : undefined),
      };
    case 'split':
      return { handled: true, value: str.split(String(args[0] ?? '')) };
    case 'replace':
      return { handled: true, value: str.replace(String(args[0] ?? ''), String(args[1] ?? '')) };
    case 'replaceAll':
      return { handled: true, value: str.split(String(args[0] ?? '')).join(String(args[1] ?? '')) };
    case 'repeat': {
      const count = Math.min(MAX_REPEAT, Math.max(0, Math.trunc(Number(args[0] ?? 0))));
      return { handled: true, value: str.repeat(count) };
    }
    case 'padStart':
      return {
        handled: true,
        value: str.padStart(Math.min(200, Math.max(0, Math.trunc(Number(args[0] ?? 0)))), args[1] !== undefined ? String(args[1]) : ' '),
      };
    case 'padEnd':
      return {
        handled: true,
        value: str.padEnd(Math.min(200, Math.max(0, Math.trunc(Number(args[0] ?? 0)))), args[1] !== undefined ? String(args[1]) : ' '),
      };
    case 'charAt':
      return { handled: true, value: str.charAt(Math.trunc(Number(args[0] ?? 0))) };
    case 'at': {
      const idx = Math.trunc(Number(args[0] ?? 0));
      return { handled: true, value: idx < 0 ? str[str.length + idx] : str[idx] };
    }
    default:
      return { handled: false, value: undefined };
  }
}

export function invokeNumberMethod(num: number, method: string, args: unknown[]): { handled: boolean; value: unknown } {
  if (method === 'toFixed') {
    const digits = Math.min(10, Math.max(0, Math.trunc(Number(args[0] ?? 0))));
    return { handled: true, value: num.toFixed(digits) };
  }
  if (method === 'toString') return { handled: true, value: String(num) };
  return { handled: false, value: undefined };
}

export function invokeObjectStaticMethod(method: string, args: unknown[]): { handled: boolean; value: unknown } {
  const first = args[0];
  const isPlain = Boolean(first && typeof first === 'object' && !Array.isArray(first));
  const safeKeys = (obj: Record<string, unknown>) =>
    Object.keys(obj).filter((k) => !BLOCKED_KEYS.has(k) && k !== '__model');

  switch (method) {
    case 'keys':
      return { handled: true, value: isPlain ? safeKeys(first as Record<string, unknown>) : [] };
    case 'values':
      return {
        handled: true,
        value: isPlain ? safeKeys(first as Record<string, unknown>).map((k) => (first as Record<string, unknown>)[k]) : [],
      };
    case 'entries':
      return {
        handled: true,
        value: isPlain ? safeKeys(first as Record<string, unknown>).map((k) => [k, (first as Record<string, unknown>)[k]]) : [],
      };
    case 'fromEntries': {
      const out: Record<string, unknown> = {};
      if (Array.isArray(first)) {
        for (const pair of first) {
          if (Array.isArray(pair) && pair.length >= 2) {
            const k = String(pair[0]);
            if (!BLOCKED_KEYS.has(k)) out[k] = pair[1];
          }
        }
      }
      return { handled: true, value: out };
    }
    case 'hasOwn': {
      const key = String(args[1] ?? '');
      return {
        handled: true,
        value: isPlain && !BLOCKED_KEYS.has(key) && Object.prototype.hasOwnProperty.call(first, key),
      };
    }
    case 'assign': {
      const out: Record<string, unknown> = {};
      for (const src of args) {
        if (src && typeof src === 'object' && !Array.isArray(src)) {
          for (const k of safeKeys(src as Record<string, unknown>)) {
            out[k] = (src as Record<string, unknown>)[k];
          }
        }
      }
      return { handled: true, value: out };
    }
    case 'freeze':
      return { handled: true, value: isPlain ? { ...(first as Record<string, unknown>) } : first };
    default:
      return { handled: false, value: undefined };
  }
}

export function readMathConstant(prop: string): number | undefined {
  switch (prop) {
    case 'PI': return Math.PI;
    case 'E': return Math.E;
    case 'SQRT2': return Math.SQRT2;
    case 'LN2': return Math.LN2;
    case 'LN10': return Math.LN10;
    default: return undefined;
  }
}

export function invokeMathStaticMethod(method: string, args: unknown[]): { handled: boolean; value: unknown } {
  const nums = args.map((a) => Number(a));
  const a0 = nums[0] ?? 0;
  const a1 = nums[1] ?? 0;
  switch (method) {
    case 'floor': return { handled: true, value: Math.floor(a0) };
    case 'ceil': return { handled: true, value: Math.ceil(a0) };
    case 'round': return { handled: true, value: Math.round(a0) };
    case 'trunc': return { handled: true, value: Math.trunc(a0) };
    case 'abs': return { handled: true, value: Math.abs(a0) };
    case 'sign': return { handled: true, value: Math.sign(a0) };
    case 'min': return { handled: true, value: nums.length > 0 ? Math.min(...nums) : Infinity };
    case 'max': return { handled: true, value: nums.length > 0 ? Math.max(...nums) : -Infinity };
    case 'sqrt': return { handled: true, value: Math.sqrt(a0) };
    case 'pow': return { handled: true, value: Math.pow(a0, a1) };
    case 'random': return { handled: true, value: Math.random() };
    case 'sin': return { handled: true, value: Math.sin(a0) };
    case 'cos': return { handled: true, value: Math.cos(a0) };
    case 'tan': return { handled: true, value: Math.tan(a0) };
    case 'atan2': return { handled: true, value: Math.atan2(a0, a1) };
    case 'hypot': return { handled: true, value: Math.hypot(...nums) };
    case 'log': return { handled: true, value: Math.log(a0) };
    case 'exp': return { handled: true, value: Math.exp(a0) };
    case 'clamp': return { handled: true, value: Math.min(nums[2] ?? 100, Math.max(a1, a0)) };
    default: return { handled: false, value: undefined };
  }
}
