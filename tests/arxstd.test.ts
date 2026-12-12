import assert from 'node:assert/strict';
import test from 'node:test';
import { runArx } from '../src';

test('ARX Standard runs Hello World and std(...) output levels', () => {
  const res = runArx(`
std("Hello World!")
print("Alias works")
std.warn("Low battery")
`);
  assert.equal(res.ok, true);
  assert.deepEqual(
    res.output.map((e) => `${e.level}:${e.message}`),
    ['log:Hello World!', 'log:Alias works', 'warn:Low battery'],
  );
});

test('ARX Standard enforces @state mutability and const immutability with try/catch/finally', () => {
  const res = runArx(`
@state count = 10
const LIMIT = 100
count++
count *= 2
std("count:", count)

try {
  LIMIT = 200
} catch (err) {
  std("blocked:", err)
} finally {
  std("done")
}
`);
  assert.equal(res.ok, true);
  assert.deepEqual(
    res.output.map((e) => e.message),
    ['count: 22', "blocked: TypeError: Cannot reassign constant 'LIMIT'", 'done'],
  );
});

test('ARX Standard executes if/else-if/else, switch, for, while, ranges, break, continue, and loop guard', () => {
  const res = runArx(`
@state sum = 0
for (i = 1; i <= 5; i++) {
  if (i == 3) continue
  sum += i
}
std("sum:", sum)

@state w = 0
while (w < 10) {
  if (w == 4) break
  w++
}
std("while:", w)

@state r = 0
for n in 1..4 {
  r += n
}
std("range:", r)

switch ("Lotus") {
  case "Rose":
    std("rose")
    break
  case "Lotus":
    std("lotus")
    break
  default:
    std("other")
}
`);
  assert.equal(res.ok, true);
  assert.deepEqual(res.output.map((e) => e.message), ['sum: 12', 'while: 4', 'range: 10', 'lotus']);

  const inf = runArx(`
@state k = 0
while (true) { k++ }
`);
  assert.equal(inf.ok, false);
  assert.ok(inf.error?.includes('Loop iteration limit exceeded'));
});

test('ARX Standard supports closures, rest params, spread, destructuring, ??, ?., **, and array HOFs', () => {
  const res = runArx(`
fn makeAdder(base) {
  fn add(n) => base + n
  return add
}
fn sumAll(...nums) {
  return nums.reduce((a, b) => a + b, 0)
}

const add10 = makeAdder(10)
std("closure:", add10(7))
std("rest:", sumAll(2, 4, 6, 8))

const a = ["Rose", "Tulip"]
const b = [...a, "Lotus"]
b[1] = "Orchid"
const [first, second] = b
std("arr:", first, second, b.length)

const obj = { title: "Flora", meta: null }
const { title } = obj
std("safe:", title, obj?.meta?.tag ?? "guest", 2 ** 5)

const out = [1, 2, 3, 4].filter((x) => x >= 2).map((x) => x * 10)
std("hof:", out.join("-"))
`);
  assert.equal(res.ok, true);
  assert.deepEqual(res.output.map((e) => e.message), [
    'closure: 17',
    'rest: 20',
    'arr: Rose Orchid 3',
    'safe: Flora guest 32',
    'hof: 20-30-40',
  ]);
});

test('ARX Standard supports OOP model/class, extends, override, super, enum, static, and private encapsulation', () => {
  const res = runArx(`
enum Status { Draft, Published }

model Product(name, price = 100) {
  static version = "1.0"
  private secret = 999
  stock = 5
  fn label() => "\${name} — $\${price}"
  fn sell(qty = 1) {
    stock -= qty
    std("left:", stock)
  }
}

class DiscountProduct(name, price, discount = 10) extends Product(name, price) {
  override fn label() => "\${super.label()} (-\${discount}%)"
  fn finalPrice() => price - (price * discount / 100)
}

@state item = DiscountProduct("Lamp", 120, 10)
std("label:", item.label())
std("final:", item.finalPrice())
std("meta:", Status.Published, Product.version)
item.sell(2)

try {
  std(item.secret)
} catch (err) {
  std("encap:", err)
}
`);
  assert.equal(res.ok, true);
  assert.deepEqual(res.output.map((e) => e.message), [
    'label: Lamp — $120 (-10%)',
    'final: 108',
    'meta: Published 1.0',
    'left: 3',
    "encap: Error: Cannot access private field 'secret' on DiscountProduct",
  ]);
});

test('ARX Standard v1.1 supports complete Array, String, Object, and Number methods', () => {
  const res = runArx(`
@state list = ["Rose", "Tulip"]
list.push("Orchid")
list.unshift("Lily")
const last = list.pop()
const first = list.shift()
const nums = [30, 10, 20]
std("arr:", list.join("-"), last, first, nums.sort().join(","), nums.some((n) => n > 25), nums.every((n) => n > 0), nums.findIndex((n) => n == 20), nums.at(-1))
std("flat:", [[1, 2], [3, 4]].flat().join("."))

const s = "  Golden Lotus  "
std("str:", s.trim().startsWith("Golden"), s.trim().endsWith("Lotus"), "a-b-c".replaceAll("-", "/"), "7".padStart(3, "0"), "*".repeat(3), "abc".at(-1))

const obj = { a: 1, b: 2 }
const merged = Object.assign(obj, { c: 3 })
const rebuilt = Object.fromEntries([["x", 9]])
std("obj:", Object.keys(obj).join(","), Object.values(obj).join(","), Object.hasOwn(obj, "a"), merged.c, rebuilt.x)
std("num:", (3.14159).toFixed(2))
`);
  assert.equal(res.ok, true);
  assert.deepEqual(res.output.map((e) => e.message), [
    'arr: Rose-Tulip Orchid Lily 10,20,30 true true 2 20',
    'flat: 1.2.3.4',
    'str: true true a/b/c 007 *** c',
    'obj: a,b 1,2 true 3 9',
    'num: 3.14',
  ]);
});
