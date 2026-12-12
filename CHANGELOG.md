# Changelog

All notable changes to the **ARX Standard (`arxstd`)** are documented in this file.

## [1.2.0] - 2026-12-12

### Fixed
- **Rest Destructuring Hang (Critical):** Added full `...rest` support for array (`const [a, ...r] = arr`) and object (`const { a, ...rest } = obj`) destructuring plus forward-progress guards across all parser loops to eliminate infinite loops on malformed input.
- **Lexer Hyphen & Modulo Precision:** Removed `-` from identifier continuation (`isAlphaNum`) so tight subtractions (`n-1`, `a-b`) lex cleanly, fixing recursion (`fib(n-1)`) and tight `.sort((a,b)=>a-b)` comparators; fixed `10%3` modulo vs CSS `%` unit disambiguation.
- **Method Dispatch & Bare Lambdas:** Fixed chained string/array method calls (e.g. `"  hi  ".trim()`) being intercepted by global builtins, and fixed bare-parameter lambdas (`x => x == 10`) inside call arguments.
- **IEEE-754 Division, Right-Associative `**`, `|>` Pipe, and Script `"${expr}"`:** Standard IEEE-754 `/` and `%`, right-associative exponentiation (`2 ** 3 ** 2 === 512`), full `|>` pipe chaining, and `"${expr}"` interpolation in scripts.
- **Unified Security & Resource Limits:** Centralized `BLOCKED_KEYS`, `MAX_CALL_DEPTH (64)`, `MAX_LOOP_ITERS (2000)`, `MAX_AST_DEPTH (64)`, `MAX_ARRAY_LENGTH`, and `MAX_STRING_LENGTH` in `src/security.ts`; model recursion now throws `RangeError` cleanly.

### Added
- 8 new automated test suites (`regressions`, `stdlib-edge`, `differential`, `fuzz-resilience`, `security-limits`, `control-flow-scope`, `oop-edge`, `diagnostics`).
- GitHub Actions CI workflow (`.github/workflows/ci.yml`) testing Node 20 and Node 22 with `npm run typecheck` and `npm test`.

## [1.1.0] - 2026-12-12

### Added
- **21 Array Standard Methods:** `map`, `filter`, `reduce`, `find`, `findIndex`, `some`, `every`, `forEach`, `includes`, `indexOf`, `at`, `join`, `slice`, `concat`, `flat` (depth-capped at 4), `reverse`, `sort`, `push`, `pop`, `shift`, and `unshift`.
- **18 String Standard Methods:** `toUpperCase`/`upper`, `toLowerCase`/`lower`, `trim`, `trimStart`, `trimEnd`, `includes`, `startsWith`, `endsWith`, `indexOf`, `slice`, `substring`, `split`, `replace`, `replaceAll`, `repeat` (capped at 100), `padStart`/`padEnd` (capped at 200), `charAt`, and `at`.
- **7 Object Static Methods:** `Object.keys`, `Object.values`, `Object.entries`, `Object.fromEntries`, `Object.hasOwn`, `Object.assign`, and `Object.freeze` (all filtering `__proto__`, `constructor`, `prototype`, and internal `__model` keys).
- **Number Formatting Methods:** `toFixed` (capped at 10 digits) and `toString`.
- Standalone runnable example `examples/methods.arx` (`npm run run:methods`) and unit tests in `tests/arxstd.test.ts`.

## [1.0.0] - 2026-12-11

### Added
- Initial public release of the **ARX Programming & Interface Language Standard (v1.0)** by Arqify.
- Sandboxed lexer, parser, and standalone reference runtime (`std`, `@state`, `const`, control flow, closures, OOP `model`/`class`/`extends`/`override`/`super`/`enum`/`static`/`private`).
- Technical Whitepaper archived on Zenodo: DOI `10.5281/zenodo.25095206`.
