import assert from 'node:assert/strict';
import test from 'node:test';
import { runArx } from '../src';

test('Regression #1: array and object rest destructuring never hangs and binds remaining items', () => {
  const res = runArx(`
const [a, ...r] = [1, 2, 3, 4]
const [only, ...empty] = [42]
const { x, ...rest } = { x: 10, y: 20, z: 30 }
std(a, r.join(","), only, empty.length, x, rest.y, rest.z)
`);
  assert.equal(res.ok, true);
  assert.deepEqual(res.output.map((e) => e.message), ['1 2,3,4 42 0 10 20 30']);
});

test('Regression #2: tight subtraction (n-1, a-b) and real recursion (fib, factorial) work cleanly', () => {
  const res = runArx(`
fn fib(n) {
  if (n <= 1) return n
  return fib(n-1) + fib(n-2)
}
fn fact(n) {
  if (n <= 1) return 1
  return n * fact(n-1)
}
fn countdown(n) {
  if (n <= 0) return 0
  return 1 + countdown(n-1)
}
std(fib(0), fib(1), fib(5), fib(10), fact(6), countdown(40))
`);
  assert.equal(res.ok, true);
  assert.deepEqual(res.output.map((e) => e.message), ['0 1 5 55 720 40']);
});

test('Regression #3: IEEE-754 division and modulo preserve full precision and Infinity/NaN', () => {
  const res = runArx(`
std(1 / 0, -1 / 0, 0 / 0, 1 / 3, 10%3, 10 / 4)
@state v = 1
v /= 3
std(v)
`);
  assert.equal(res.ok, true);
  assert.equal(res.output[0].values[0], Infinity);
  assert.equal(res.output[0].values[1], -Infinity);
  assert.ok(Number.isNaN(res.output[0].values[2]));
  assert.equal(res.output[0].values[3], 1 / 3);
  assert.equal(res.output[0].values[4], 1);
  assert.equal(res.output[0].values[5], 2.5);
  assert.equal(res.output[1].values[0], 1 / 3);
});

test('Regression #4: sort comparator works with tight arrow syntax, spaced arrow, and named fn', () => {
  const res = runArx(`
fn desc(a, b) => b-a
const asc = [3, 1, 2, 10, 5].sort((a,b)=>a-b)
const dsc = [3, 1, 2, 10, 5].sort(desc)
const byLen = ["aaa", "b", "cc"].sort((a,b)=>a.length-b.length)
std(asc.join(","), dsc.join(","), byLen.join(","))
`);
  assert.equal(res.ok, true);
  assert.deepEqual(res.output.map((e) => e.message), ['1,2,3,5,10 10,5,3,2,1 b,cc,aaa']);
});

test('Regression #5: exponentiation (**) is right-associative and handles unary precedence', () => {
  const res = runArx(`
std(2 ** 3 ** 2, 2 ** 3 ** 1, (-2) ** 2, -(2 ** 2), 2 ** -3)
`);
  assert.equal(res.ok, true);
  assert.deepEqual(res.output[0].values, [512, 8, 4, -4, 0.125]);
});

test('Regression #6: pipe operator (|>) chains closures, lambdas, builtins, and partial calls', () => {
  const res = runArx(`
fn dbl(x) => x * 2
fn add(a, b) => a + b
const r1 = 3 |> dbl
const r2 = 3 |> dbl |> (n => n + 1) |> add(10)
const r3 = "  hello world  " |> trim |> upper
std(r1, r2, r3)
`);
  assert.equal(res.ok, true);
  assert.deepEqual(res.output.map((e) => e.message), ['6 17 HELLO WORLD']);
});

test('Regression #7: string interpolation "${expr}" works in scripts while single quotes and escapes stay literal', () => {
  const res = runArx(`
const name = "ARX"
const n = 7
const arr = [10, 20, 30]
std("Hello \${name}! \${n} * 2 = \${n * 2}, len=\${arr.length}")
std('Literal \${name}')
std("Escaped \\\${name}")
`);
  assert.equal(res.ok, true);
  assert.deepEqual(res.output.map((e) => e.message), [
    'Hello ARX! 7 * 2 = 14, len=3',
    'Literal ${name}',
    'Escaped ${name}',
  ]);
});
