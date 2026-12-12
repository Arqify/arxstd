# ARX Standard (`arxstd` v1.1)

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.25095206.svg)](https://doi.org/10.5281/zenodo.25095206)
[![License: MIT](https://img.shields.io/badge/License-MIT-black.svg)](./LICENSE)

Official **ARX Programming & Interface Language Standard (v1.1)** — Zero-Trust lexer, parser, specification, standard methods, and standalone reference runtime by **Arqify**.

- **Website:** [arqify.com](https://arqify.com)
- **Official Tutorial & Spec:** [docs.arqify.com](https://docs.arqify.com) · [Specification v1.0](https://docs.arqify.com/specification)
- **Technical Whitepaper (Zenodo DOI):** [10.5281/zenodo.25095206](https://doi.org/10.5281/zenodo.25095206)
- **Live Interactive Playground:** [arqify.com/playground](https://arqify.com/playground)
- **Author:** Abdur Rahman (Arqify)

---

## Hello World in ARX

```arx
std("Hello World!")
```

## Language Highlights (v1.1)

- **Clean Mutability Model:** `@state` for reactive mutable state, `const` for strictly immutable constants (no legacy `var`/`let` ambiguity).
- **Modern Control Flow:** `if (...) { } else if (...) { } else { }`, `switch / case / default`, `for (i = 0; ...)`, `for item in 1..5`, `while`, `do...while`, `break`, `continue`, and `try / catch / finally / throw`.
- **OOP (`model` & `class`):** Primary constructors with defaults, single inheritance (`extends`), `override`, `super`, `static` members, `private` field encapsulation, and `enum`.
- **Complete Standard Methods (v1.1):** 21 Array methods (`map`, `filter`, `reduce`, `find`, `findIndex`, `some`, `every`, `forEach`, `includes`, `indexOf`, `at`, `join`, `slice`, `concat`, `flat`, `reverse`, `sort`, `push`, `pop`, `shift`, `unshift`), 18 String methods (`trim`, `trimStart`, `trimEnd`, `toUpperCase`, `toLowerCase`, `includes`, `startsWith`, `endsWith`, `indexOf`, `slice`, `substring`, `split`, `replace`, `replaceAll`, `repeat`, `padStart`, `padEnd`, `charAt`, `at`), 7 Object methods (`Object.keys`, `Object.values`, `Object.entries`, `Object.fromEntries`, `Object.hasOwn`, `Object.assign`, `Object.freeze`), and Number formatting (`toFixed`).
- **Zero-Trust Sandbox:** Pure AST execution with zero `eval()`, zero `new Function()`, prototype-pollution immunity, and bounded loop/call-stack/repeat/pad protection.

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

## Quickstart

```bash
npm install
npm test
npm run run:hello
npm run run:oop
npm run run:flow
npm run run:methods
```

---

## License

MIT License © 2026 Abdur Rahman (Arqify). See [LICENSE](./LICENSE).
