import assert from 'node:assert/strict';
import test from 'node:test';
import { runArx } from '../src';

test('OOP: 3-level inheritance with super chaining and method overrides', () => {
  const res = runArx(`
model Base(name) {
  fn tag() => name
}
class Mid(name, tier) extends Base(name) {
  override fn tag() => "\${super.tag()}-\${tier}"
}
class Leaf(name, tier, code) extends Mid(name, tier) {
  override fn tag() => "\${super.tag()}#\${code}"
}
const item = Leaf("Studio", "Pro", 42)
std(item.tag())
`);
  assert.equal(res.ok, true, res.error);
  assert.deepEqual(res.output.map((e) => e.message), ['Studio-Pro#42']);
});

test('OOP: circular inheritance terminates safely without hanging or crashing', () => {
  const start = Date.now();
  const res = runArx(`
class A() extends B() {
  fn ping() => "a"
}
class B() extends A() {
  fn pong() => "b"
}
const a = A()
std(a)
`);
  assert.ok(Date.now() - start < 1000, 'Circular inheritance took too long');
  assert.equal(typeof res.ok, 'boolean');
});

test('OOP: private fields block both external read and external mutation', () => {
  const res = runArx(`
model Vault(initial) {
  private pin = initial
  fn verify(guess) => guess == pin
}
@state v = Vault(1234)
std("verify:", v.verify(1234), v.verify(9999))
try {
  std(v.pin)
} catch (err) {
  std("readBlocked:", err)
}
try {
  v.pin = 0
} catch (err) {
  std("writeBlocked:", err)
}
`);
  assert.equal(res.ok, true, res.error);
  assert.equal(res.output[0]?.message, 'verify: true false');
  assert.ok(res.output[1]?.message.includes("Cannot access private field 'pin'"));
  assert.ok(res.output[2]?.message.includes("Cannot mutate private field 'pin'"));
});

test('OOP: enums with explicit numeric/string values and static model members', () => {
  const res = runArx(`
enum Http { Ok = 200, NotFound = 404, Label = "ARX" }
model Engine() {
  static version = "1.2"
  static fn double(n) => n * 2
}
std(Http.Ok, Http.NotFound, Http.Label, Engine.version, Engine.double(21))
`);
  assert.equal(res.ok, true, res.error);
  assert.deepEqual(res.output[0]?.values, [200, 404, 'ARX', '1.2', 42]);
});
