import assert from 'node:assert/strict';
import test from 'node:test';
import { parseArx, runArx, tokenizeArx } from '../src';

/**
 * Fuzzing & Resilience Suite: feeds malformed, truncated, deeply nested,
 * weird-Unicode, and 250+ pseudo-random token-soup programs to the lexer,
 * parser, and runtime. Proves ZERO hangs, ZERO unhandled exceptions, and
 * ZERO OOM crashes.
 */
const MALFORMED_CORPUS: string[] = [
  '',
  '   \n\t  ',
  'const [a, ...r] = [1, 2, 3]',
  'const [a, ...',
  'const { a, ...',
  'const [,,,...,,,] = [1]',
  'const { 123, ...rest, 456 } = {}',
  'fn (',
  'fn a(b, ...',
  'fn a(b = ) =>',
  'model M(x) { fn f() { ',
  'class A extends B(1, 2 { ',
  'enum E { A = , B = }',
  'switch (x) { case : default : }}}',
  'if (',
  'while (',
  'for (const x of',
  'for (i = 0; i < 10; i++) {',
  'try { throw } catch (',
  '"unterminated string',
  "'unterminated single",
  '`unterminated template ${1 + ',
  '/* unterminated block comment',
  '/* nested /* comment',
  '#',
  '#12',
  '#zzzzzz',
  '@',
  '@state = 1',
  '1..',
  '1 |>',
  '|> 1',
  '1 ** ** 2',
  'a?.?.b',
  '[[[[[[[[[[',
  '{{{{{{{{{{',
  '((((((((((',
  '('.repeat(200) + '1' + ')'.repeat(200),
  '['.repeat(200) + '1' + ']'.repeat(200),
  '{'.repeat(120) + 'a: 1' + '}'.repeat(120),
  '1 + '.repeat(200) + '1',
  'std("বাংলা 🚀 日本語 \u0000 \u202E")',
  'const 🚀 = 1',
  '\\ \\ \\ !!! ??? ;;;',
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

const TOKENS = [
  'const', '@state', 'fn', 'model', 'class', 'enum', 'if', 'else', 'while', 'for', 'switch',
  'case', 'default', 'try', 'catch', 'finally', 'return', 'throw', 'break', 'continue',
  'a', 'b', 'x', '0', '1', '"hi"', '"${a}"', "'raw'", 'true', 'false', 'null',
  '(', ')', '{', '}', '[', ']', ',', ':', '.', '?.', '...', '=>', '|>', '..',
  '+', '-', '*', '/', '%', '**', '=', '==', '===', '!=', '<', '>', '&&', '||', '??', '!', '?',
  '\n', ' ',
];

test('Fuzz: all malformed, truncated, and deeply nested corpus inputs terminate cleanly without throwing', () => {
  for (const src of MALFORMED_CORPUS) {
    const start = Date.now();
    const lex = tokenizeArx(src);
    assert.ok(Array.isArray(lex.tokens));
    const parsed = parseArx(src);
    assert.ok(parsed.program);
    const res = runArx(src);
    assert.equal(typeof res.ok, 'boolean');
    assert.ok(Date.now() - start < 2000, `Input took too long (>2s): ${src.slice(0, 40)}`);
  }
});

test('Fuzz: 250 randomized token-soup programs never hang, crash, or leak uncaught errors', () => {
  const rand = mulberry32(99887766);
  for (let i = 0; i < 250; i += 1) {
    const len = 3 + Math.floor(rand() * 28);
    let src = '';
    for (let k = 0; k < len; k += 1) {
      src += TOKENS[Math.floor(rand() * TOKENS.length)] + (rand() < 0.6 ? ' ' : '');
    }
    const res = runArx(src);
    assert.equal(typeof res.ok, 'boolean');
    assert.ok(Array.isArray(res.diagnostics));
    assert.ok(Array.isArray(res.output));
  }
});

test('Fuzz: deeply nested parentheses emit max_nesting_depth diagnostic instead of JS stack overflow', () => {
  const deep = '('.repeat(150) + '42' + ')'.repeat(150);
  const res = runArx(`std(${deep})`);
  assert.equal(res.ok, false);
  assert.ok(res.diagnostics.some((d) => d.code === 'max_nesting_depth'));
});
