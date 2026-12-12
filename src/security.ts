/**
 * Centralized runtime safety invariants and resource limits for ARX Standard.
 * Imported across parser, runtime, model runtime, and method dispatch (single source of truth).
 */
export const BLOCKED_KEYS = new Set<string>(['__proto__', 'constructor', 'prototype']);

export const MAX_LOOP_ITERS = 2000;
export const MAX_CALL_DEPTH = 64;
export const MAX_INHERITANCE_DEPTH = 8;
export const MAX_AST_DEPTH = 64;
export const MAX_ARRAY_LENGTH = 10_000;
export const MAX_STRING_LENGTH = 100_000;
export const MAX_REPEAT = 100;
export const MAX_DIAGNOSTICS = 200;

export function isBlockedKey(key: string): boolean {
  return BLOCKED_KEYS.has(key);
}

export function clampString(str: string): string {
  return str.length > MAX_STRING_LENGTH ? str.slice(0, MAX_STRING_LENGTH) : str;
}
