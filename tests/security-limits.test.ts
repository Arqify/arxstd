import assert from 'node:assert/strict';
import test from 'node:test';
import { runArx } from '../src';

/**
 * Zero-Trust Security & Resource Limits Suite:
 * Verifies prototype-pollution immunity across every access vector,
 * loop/recursion/size resource ceilings, ReDoS safety, and post-error recovery.
 */
test('Security: prototype pollution blocked across dot, bracket, spread, destructuring, and Object helpers', () => {
  const beforePolluted = ({} as Record<string, unknown>).polluted;
  const res = runArx(`
const target = { a: 1 }
target.__proto__ = { polluted: true }
target.constructor = "hacked"
target.prototype = "hacked"
const fromLit = { __proto__: { polluted: true }, constructor: 1, prototype: 2, safe: 42 }
const spreadObj = { ...fromLit }
const { __proto__, constructor, prototype, ...rest } = fromLit
const assigned = Object.assign({}, { __proto__: { polluted: true }, ok: 1 })
const fromEntries = Object.fromEntries([["__proto__", { polluted: true }], ["constructor", 9], ["clean", 7]])
std(
  target["__proto__"],
  target["constructor"],
  target["prototype"],
  Object.keys(fromLit).join(","),
  Object.hasOwn(fromLit, "__proto__"),
  spreadObj.safe,
  rest.safe,
  assigned.ok,
  fromEntries.clean
)
`);
  assert.equal(res.ok, true, res.error);
  assert.equal(({} as Record<string, unknown>).polluted, beforePolluted);
  assert.deepEqual(res.output[0]?.values, [undefined, undefined, undefined, 'safe', false, 42, 42, 1, 7]);
});

test('Resource limits: loop guard passes at 2000 iterations and trips at 2001', () => {
  const atLimit = runArx(`
@state c = 0
while (c < 2000) { c++ }
std(c)
`);
  assert.equal(atLimit.ok, true);
  assert.equal(atLimit.output[0]?.values[0], 2000);

  const overLimit = runArx(`
@state c = 0
while (c < 2001) { c++ }
`);
  assert.equal(overLimit.ok, false);
  assert.ok(overLimit.error?.includes('Loop iteration limit exceeded'));
});

test('Resource limits: script recursion passes within 64 frames and trips above 64', () => {
  const safeRec = runArx(`
fn climb(n) {
  if (n <= 0) return 0
  return 1 + climb(n - 1)
}
std(climb(50))
`);
  assert.equal(safeRec.ok, true);
  assert.equal(safeRec.output[0]?.values[0], 50);

  const overRec = runArx(`
fn inf(n) => inf(n + 1)
std(inf(0))
`);
  assert.equal(overRec.ok, false);
  assert.ok(overRec.error?.includes('Maximum call stack exceeded'));
});

test('Resource limits: model recursion throws RangeError instead of silently returning undefined', () => {
  const res = runArx(`
model Loop() {
  fn spin() => this.spin()
}
@state m = Loop()
std(m.spin())
`);
  assert.equal(res.ok, false);
  assert.ok(res.error?.includes('Maximum call stack exceeded'));
});

test('Security: ReDoS-like inputs in replace, replaceAll, and split execute in linear time', () => {
  const start = Date.now();
  const evil = 'a'.repeat(500) + '!';
  const res = runArx(`
const s = "${evil}"
const r1 = s.replace("(a+)+$", "X")
const r2 = s.replaceAll("a", "b")
const r3 = s.split("(a+)+")
std(r1.length, r2.length, r3.length)
`);
  assert.equal(res.ok, true);
  assert.ok(Date.now() - start < 500, 'ReDoS-like string method call took too long');
  assert.deepEqual(res.output[0]?.values, [501, 501, 1]);
});

test('Recovery: runtime remains 100% clean and usable immediately after a failed run', () => {
  const failed = runArx(`throw "boom"`);
  assert.equal(failed.ok, false);
  assert.equal(failed.error, 'boom');

  const next = runArx(`std("recovered", 2 + 2)`);
  assert.equal(next.ok, true);
  assert.deepEqual(next.output.map((e) => e.message), ['recovered 4']);
});
