# ARX Standard (`arxstd` v1.2)

[![CI](https://github.com/Arqify/arxstd/actions/workflows/ci.yml/badge.svg)](https://github.com/Arqify/arxstd/actions/workflows/ci.yml)
[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.25095206.svg)](https://doi.org/10.5281/zenodo.25095206)
[![License: MIT](https://img.shields.io/badge/License-MIT-black.svg)](./LICENSE)

Reference lexer, recursive-descent parser, language specification, standard methods, and standalone sandboxed AST runtime for the **ARX Programming & Interface Language (v1.2)** by **Arqify**.

> **Project Status:** Active reference implementation (`v1.2.0`) with zero runtime dependencies, automated regression, differential (JS vs. ARX), fuzz, security-limit, and diagnostics test suites. Designed for clean maintainability and continuous hardening.

- **Website:** [arqify.com](https://arqify.com)
- **Official Tutorial & Spec:** [docs.arqify.com](https://docs.arqify.com) · [Specification v1.0](https://docs.arqify.com/specification)
- **Technical Whitepaper (Zenodo DOI):** [10.5281/zenodo.25095206](https://doi.org/10.5281/zenodo.25095206)
- **Live Interactive Playground:** [arqify.com/playground](https://arqify.com/playground)

---

## Hello World in ARX

```arx
std("Hello World!")
```

## Language Highlights (v1.2)

- **Clean Mutability Model:** `@state` for reactive mutable state, `const` for strictly immutable constants (including array/object `...rest` destructuring).
- **Modern Control Flow & Expressions:** `if / else if / else`, `switch / case / default`, `for`, `for..in`, `while`, `do...while`, `try / catch / finally / throw`, right-associative `**`, IEEE-754 division/modulo, `|>` pipe chaining, and `"${expr}"` string interpolation.
- **OOP (`model` & `class`):** Primary constructors with defaults, single inheritance (`extends`), `override`, `super`, `static` members, `private` field encapsulation, and `enum`.
- **Standard Methods:** 21 Array methods, 18 String methods, 7 Object static methods, and Number formatting (`toFixed`).
- **Safe Sandboxed Execution:** Pure AST interpreter with no `eval()` / `new Function()`, centralized `BLOCKED_KEYS` prototype-pollution guards (`__proto__`, `constructor`, `prototype`), and bounded loop (`2000`), call-stack (`64`), AST nesting (`64`), array (`10,000`), and string (`100,000`) limits.

---

## OOP Example

```arx
enum Status { Draft, Published, Archived }

model Product(name, price = 100) {
  static version = "1.0"
  private costCode = 4821
  stock = 5

  fn label() => "${name} — $${price}"
  fn sell(qty = 1) {
    if (stock >= qty) {
      stock -= qty
      std("Sold", qty, "of", name, "| Left:", stock)
    } else {
      std.warn(name, "is out of stock")
    }
  }
}

class DiscountProduct(name, price, discount = 10) extends Product(name, price) {
  override fn label() => "${super.label()} (-${discount}%)"
  fn finalPrice() => price - (price * discount / 100)
}

@state item = DiscountProduct("Botanical Lamp", 120, 10)
std("Label:", item.label())
std("Final Price:", item.finalPrice(), "USD")
item.sell(2)
```

---

## Quickstart & Verification

```bash
npm install
npm run typecheck
npm test
npm run run:hello
npm run run:oop
npm run run:flow
npm run run:methods
```

---

## License

MIT License © 2026 Arqify. See [LICENSE](./LICENSE).
