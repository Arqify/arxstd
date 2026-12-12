# Changelog

All notable changes to the **ARX Standard (`arxstd`)** are documented in this file.

## [1.1.0] - 2026-12-12

### Added
- **21 Array Standard Methods:** `map`, `filter`, `reduce`, `find`, `findIndex`, `some`, `every`, `forEach`, `includes`, `indexOf`, `at`, `join`, `slice`, `concat`, `flat` (depth-capped at 4), `reverse`, `sort`, `push`, `pop`, `shift`, and `unshift`.
- **18 String Standard Methods:** `toUpperCase`/`upper`, `toLowerCase`/`lower`, `trim`, `trimStart`, `trimEnd`, `includes`, `startsWith`, `endsWith`, `indexOf`, `slice`, `substring`, `split`, `replace`, `replaceAll`, `repeat` (Zero-Trust capped at 100), `padStart`/`padEnd` (capped at 200), `charAt`, and `at`.
- **7 Object Static Methods:** `Object.keys`, `Object.values`, `Object.entries`, `Object.fromEntries`, `Object.hasOwn`, `Object.assign`, and `Object.freeze` (all filtering `__proto__`, `constructor`, `prototype`, and internal `__model` keys).
- **Number Formatting Methods:** `toFixed` (capped at 10 digits) and `toString`.
- Standalone runnable example `examples/methods.arx` (`npm run run:methods`) and unit tests in `tests/arxstd.test.ts`.

## [1.0.0] - 2026-12-11

### Added
- Initial public release of the **ARX Programming & Interface Language Standard (v1.0)** by Abdur Rahman (Arqify).
- Zero-Trust lexer, parser, and standalone reference runtime (`std`, `@state`, `const`, control flow, closures, OOP `model`/`class`/`extends`/`override`/`super`/`enum`/`static`/`private`).
- Technical Whitepaper archived on Zenodo: DOI `10.5281/zenodo.25095206`.
