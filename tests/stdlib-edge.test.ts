import assert from 'node:assert/strict';
import test from 'node:test';
import { runArx } from '../src';

interface StdlibCase {
  name: string;
  src: string;
  expected: unknown[];
}

const STDLIB_CASES: StdlibCase[] = [
  {
    name: 'Array map/filter/reduce on empty & populated arrays',
    src: `
const empty = []
std(empty.map(x => x * 2).length, empty.filter(x => x > 0).length, empty.reduce((a, b) => a + b, 99), [1, 2, 3].reduce((a, b) => a + b))
`,
    expected: [0, 0, 99, 6],
  },
  {
    name: 'Array find/findIndex/some/every/includes/indexOf edge cases',
    src: `
const a = [5, 10, 15]
std(a.find(x => x > 100), a.findIndex(x => x > 100), a.some(x => x == 10), a.every(x => x > 0), [].every(x => x > 0), [].some(x => x > 0), a.includes(15), a.indexOf(99))
`,
    expected: [undefined, -1, true, true, true, false, true, -1],
  },
  {
    name: 'Array at/slice/concat/flat/reverse with negative indices and bounds',
    src: `
const a = [10, 20, 30, 40]
std(a.at(0), a.at(-1), a.at(-99), a.slice(1, 3).join(","), a.slice(-2).join(","), [1].concat([2, 3], 4).join(","), [[1, [2, [3]]]].flat(2).join(","), a.reverse().join(","))
`,
    expected: [10, 40, undefined, '20,30', '30,40', '1,2,3,4', '1,2,3', '40,30,20,10'],
  },
  {
    name: 'Array mutators push/pop/shift/unshift on empty and non-empty @state',
    src: `
@state xs = []
std(xs.pop(), xs.shift(), xs.push("a", "b"), xs.unshift("z"), xs.join("-"))
`,
    expected: [undefined, undefined, 2, 3, 'z-a-b'],
  },
  {
    name: 'String case, trim, search, and indexing methods',
    src: `
const s = "  Hello Arqify  "
std(s.trim(), s.trimStart(), s.trimEnd(), "abc".toUpperCase(), "XYZ".toLowerCase(), "hello".includes("ell"), "hello".indexOf("z"), "hello".startsWith("he"), "hello".endsWith("lo"))
`,
    expected: ['Hello Arqify', 'Hello Arqify  ', '  Hello Arqify', 'ABC', 'xyz', true, -1, true, true],
  },
  {
    name: 'String slice, substring, split, replace, replaceAll, pad, repeat, charAt, at',
    src: `
std("abcdef".slice(-3), "abcdef".substring(1, 4), "a,b,c".split(",").length, "a-b-a".replace("a", "X"), "a-b-a".replaceAll("a", "X"), "5".padStart(3, "0"), "5".padEnd(3, "."), "ab".repeat(3), "xyz".charAt(1), "xyz".at(-1))
`,
    expected: ['def', 'bcd', 3, 'X-b-a', 'X-b-X', '005', '5..', 'ababab', 'y', 'z'],
  },
  {
    name: 'String repeat with 0, negative, and huge values stays bounded and safe',
    src: `
std("x".repeat(0), "x".repeat(-5), "x".repeat(999999).length)
`,
    expected: ['', '', 100],
  },
  {
    name: 'Number toFixed boundary clamping (0..20) and rounding',
    src: `
std((3.14159).toFixed(2), (3.14159).toFixed(0), (5).toFixed(-2), (1.5).toFixed(4))
`,
    expected: ['3.14', '3', '5', '1.5000'],
  },
  {
    name: 'Object static methods on normal, empty, and non-object inputs',
    src: `
const o = { a: 1, b: 2 }
std(Object.keys(o).join(","), Object.values(o).join(","), Object.entries(o).length, Object.hasOwn(o, "b"), Object.hasOwn(o, "c"), Object.keys(null).length, Object.fromEntries([["k", 7]]).k)
`,
    expected: ['a,b', '1,2', 2, true, false, 0, 7],
  },
];

for (const tc of STDLIB_CASES) {
  test(`Stdlib edge case: ${tc.name}`, () => {
    const res = runArx(tc.src);
    assert.equal(res.ok, true, `Failed: ${res.error ?? JSON.stringify(res.diagnostics)}`);
    assert.deepEqual(res.output[0]?.values, tc.expected);
  });
}
