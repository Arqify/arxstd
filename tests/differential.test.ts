import assert from 'node:assert/strict';
import test from 'node:test';
import { runArx } from '../src';

/**
 * Differential Testing Suite: evaluates identical expressions in both ARX and
 * JavaScript, verifying exact equivalence across precedence, associativity,
 * arithmetic, logic, ternary, string, and array pipelines.
 */
const CURATED_EXPRS: string[] = [
  '1 + 2 * 3',
  '(1 + 2) * 3',
  '10 - 3 - 2',
  '20 / 4 / 2',
  '100 / 3',
  '17 % 5',
  '2 ** 3 ** 2',
  '(2 ** 3) ** 2',
  '2 ** 3 * 4',
  '4 * 2 ** 3',
  '-5 + 3',
  '-(5 + 3)',
  '(-2) ** 3',
  '(-2) ** 2',
  '-(2 ** 2)',
  '10-3+2*4-6/2',
  '10%3 + 20%7',
  '5 > 3 && 2 < 4',
  '5 > 10 || 2 < 4',
  '!(5 > 10) && (3 === 3)',
  '3 !== 4 ? 10 + 5 : 20',
  '3 === 4 ? 10 : 20 * 2',
  'null ?? "fallback"',
  '0 ?? "fallback"',
  'false ?? "fallback"',
  '"" ?? "fallback"',
  '"hi" + " " + "arx"',
  '"n=" + (3 + 4)',
  '[1, 2, 3, 4, 5].filter((x) => x % 2 === 1).map((x) => x * x).reduce((a, b) => a + b, 0)',
  '[10, 2, 30, 4].sort((a,b)=>a-b).join(",")',
  '[10, 2, 30, 4].sort((a,b)=>b-a).join(",")',
  '"  alpha,beta,gamma  ".trim().toUpperCase().split(",").reverse().join("|")',
];

function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function generateArithmeticExprs(count: number): string[] {
  const rand = mulberry32(20261212);
  const ops = ['+', '-', '*', '/', '%'];
  const nums = ['1', '2', '3', '4', '5', '7', '9', '12', '15'];
  const exprs: string[] = [];

  for (let i = 0; i < count; i += 1) {
    const terms = 2 + Math.floor(rand() * 4);
    let expr = nums[Math.floor(rand() * nums.length)];
    for (let t = 1; t < terms; t += 1) {
      const op = ops[Math.floor(rand() * ops.length)];
      const rhs = nums[Math.floor(rand() * nums.length)];
      const wrap = rand() < 0.3;
      const tight = rand() < 0.5;
      const sep = tight ? '' : ' ';
      expr = wrap ? `(${expr}${sep}${op}${sep}${rhs})` : `${expr}${sep}${op}${sep}${rhs}`;
    }
    exprs.push(expr);
  }
  return exprs;
}

test('Differential: curated expressions match JavaScript exactly', () => {
  for (const expr of CURATED_EXPRS) {
    const jsVal: unknown = new Function(`return (${expr});`)();
    const res = runArx(`std(${expr})`);
    assert.equal(res.ok, true, `ARX failed on "${expr}": ${res.error ?? JSON.stringify(res.diagnostics)}`);
    const arxVal = res.output[0]?.values[0];
    if (typeof jsVal === 'number' && Number.isNaN(jsVal)) {
      assert.ok(Number.isNaN(arxVal), `Expected NaN for "${expr}", got ${String(arxVal)}`);
    } else {
      assert.deepEqual(arxVal, jsVal, `Mismatch on "${expr}": ARX=${String(arxVal)} vs JS=${String(jsVal)}`);
    }
  }
});

test('Differential: 120 generated arithmetic expressions match JavaScript exactly', () => {
  const generated = generateArithmeticExprs(120);
  for (const expr of generated) {
    const jsVal = new Function(`return (${expr});`)() as number;
    const res = runArx(`std(${expr})`);
    assert.equal(res.ok, true, `ARX failed on "${expr}": ${res.error ?? JSON.stringify(res.diagnostics)}`);
    const arxVal = res.output[0]?.values[0] as number;
    if (Number.isNaN(jsVal)) {
      assert.ok(Number.isNaN(arxVal), `Expected NaN for "${expr}"`);
    } else {
      assert.equal(arxVal, jsVal, `Mismatch on "${expr}": ARX=${arxVal} vs JS=${jsVal}`);
    }
  }
});
