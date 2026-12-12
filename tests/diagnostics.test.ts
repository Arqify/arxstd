import assert from 'node:assert/strict';
import test from 'node:test';
import { parseArx, runArx } from '../src';

test('Diagnostics: unterminated string reports exact code, line, and column', () => {
  const res = runArx('const a = 1\nconst s = "hello');
  assert.equal(res.ok, false);
  const diag = res.diagnostics.find((d) => d.code === 'unterminated_string');
  assert.ok(diag, 'Expected unterminated_string diagnostic');
  assert.equal(diag.line, 2);
  assert.equal(diag.column, 11);
});

test('Diagnostics: unterminated block comment reports exact code and line', () => {
  const res = parseArx('const x = 1\n\n/* unclosed comment');
  const diag = res.diagnostics.find((d) => d.code === 'unterminated_comment');
  assert.ok(diag, 'Expected unterminated_comment diagnostic');
  assert.equal(diag.line, 3);
  assert.equal(diag.column, 1);
});

test('Diagnostics: empty directive and unexpected character report accurate coordinates', () => {
  const res1 = parseArx('const a = 1\n@');
  const d1 = res1.diagnostics.find((d) => d.code === 'empty_directive');
  assert.ok(d1);
  assert.equal(d1.line, 2);
  assert.equal(d1.column, 1);

  const res2 = parseArx('const a = 1\n~');
  const d2 = res2.diagnostics.find((d) => d.code === 'unexpected_char');
  assert.ok(d2);
  assert.equal(d2.line, 2);
  assert.equal(d2.column, 1);
});

test('Diagnostics: unexpected token in syntax error reports code and non-zero line/column', () => {
  const res = runArx('const = 123');
  assert.equal(res.ok, false);
  const diag = res.diagnostics.find((d) => d.code === 'unexpected_token');
  assert.ok(diag);
  assert.equal(diag.line, 1);
  assert.ok(diag.column >= 1);
});

test('Diagnostics: max_nesting_depth is reported cleanly without crashing', () => {
  const res = runArx(`std(${'('.repeat(80)}1${')'.repeat(80)})`);
  assert.equal(res.ok, false);
  const diag = res.diagnostics.find((d) => d.code === 'max_nesting_depth');
  assert.ok(diag);
  assert.equal(diag.line, 1);
});
