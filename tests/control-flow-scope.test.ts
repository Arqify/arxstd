import assert from 'node:assert/strict';
import test from 'node:test';
import { runArx } from '../src';

test('Control flow: nested loops isolate inner break and continue from outer loop', () => {
  const res = runArx(`
@state pairs = []
for (i = 1; i <= 3; i++) {
  for (j = 1; j <= 4; j++) {
    if (j == 2) continue
    if (j == 4) break
    pairs.push("\${i}:\${j}")
  }
}
std(pairs.join(","))
`);
  assert.equal(res.ok, true, res.error);
  assert.deepEqual(res.output.map((e) => e.message), ['1:1,1:3,2:1,2:3,3:1,3:3']);
});

test('Control flow: try/catch/finally executes finally on return and on caught/uncaught throw', () => {
  const res = runArx(`
@state trace = []
fn check(shouldThrow) {
  try {
    trace.push("try")
    if (shouldThrow) throw "boom"
    return "ok"
  } catch (e) {
    trace.push("catch:" + e)
    return "recovered"
  } finally {
    trace.push("finally")
  }
}
const a = check(false)
const b = check(true)
std(a, b, trace.join("|"))
`);
  assert.equal(res.ok, true, res.error);
  assert.deepEqual(res.output.map((e) => e.message), ['ok recovered try|finally|try|catch:boom|finally']);
});

test('Scope & closures: lexical shadowing preserves outer bindings and captures independent frames', () => {
  const res = runArx(`
const x = 10
fn makeCounter(start) {
  const x = start
  fn inc(step) => x + step
  return inc
}
const c1 = makeCounter(100)
const c2 = makeCounter(200)
if (true) {
  const x = 999
  std("inner:", x)
}
std("outer:", x, c1(5), c2(5))
`);
  assert.equal(res.ok, true, res.error);
  assert.deepEqual(res.output.map((e) => e.message), ['inner: 999', 'outer: 10 105 205']);
});

test('Control flow: switch fallthrough, default fallback, and for-of on non-iterable inputs', () => {
  const res = runArx(`
@state log = []
switch (1) {
  case 1:
    log.push("one")
  case 2:
    log.push("two")
    break
  default:
    log.push("def")
}
switch (99) {
  default:
    log.push("fallback")
    break
  case 1:
    log.push("never")
}
@state count = 0
for item in null {
  count++
}
std(log.join(","), count)
`);
  assert.equal(res.ok, true, res.error);
  assert.deepEqual(res.output.map((e) => e.message), ['one,two,fallback 0']);
});
