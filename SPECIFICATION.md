# ARX Language Specification — Version 1.2

| Field | Value |
| :--- | :--- |
| **Language Name** | ARX (`.arx`) |
| **Specification Version** | `1.2.0` |
| **DOI (Zenodo)** | `10.5281/zenodo.25095206` (`https://doi.org/10.5281/zenodo.25095206`) |
| **Author** | Abdur Rahman |
| **Organization** | Arqify (`https://arqify.com`, `https://docs.arqify.com`) |
| **Status** | Active Reference Specification (v1.2) |
| **Date** | 2026 |
| **Execution Model** | Sandboxed AST Interpreter + Deterministic Bidirectional Visual Canvas Sync |
| **Arithmetic & Limits** | IEEE-754 `/` & `%`, right-associative `**`, `|>` pipe, `MAX_LOOP_ITERS=2000`, `MAX_CALL_DEPTH=64`, `MAX_AST_DEPTH=64` |

> [!IMPORTANT]
> This specification formally defines the syntax, semantics, bidirectional AST mapping, and runtime safety invariants of the **ARX Programming & Interface Language (v1.2)** created by **Arqify**.

---

## 1. Executive Summary & Design Philosophy

**ARX** is a unified, human-readable, AI-native programming and interface language designed to eliminate the historic divide between **visual design canvases** and **production application code**.

Traditional software workflows split creation into two incompatible silos:
1. **Visual canvas tools** that offer direct spatial manipulation but lack a real programming language and only produce brittle one-way code exports.
2. **Code-first frameworks** that offer full programming power and one-way hot reload (`Code -> UI`) but cannot losslessly reflect direct canvas edits (`UI -> Code`) back into clean source files.

ARX resolves this divide through four foundational design principles:
1. **Single Unified Format (`.arx`):** Declarative UI layout, responsive styling (`clx` & `@tokens`), reactive state (`@state`), immutable constants (`const`), full imperative control flow, closures, error handling, and object-oriented programming (`model` / `class`) coexist cleanly in one language.
2. **Deterministic Bidirectional AST Sync:** Every visual element on the Arqify Canvas maps deterministically to an exact `(file, startLine, endLine)` span in `.arx` source code via an AST Source-Map—enabling lossless two-way editing without regex guesswork.
3. **Safe Execution by Default:** ARX executes through a pure AST interpreter and reactive state engine with no `eval()`, no `new Function()`, prototype-pollution guards, bounded loop/call-stack execution, and built-in XSS/SSRF sanitization.
4. **Minimal Mutability Surface:** ARX intentionally omits legacy `var`/`let` ambiguity in favor of two explicit bindings:
   - **`@state`** — reactive, mutable state (optionally persisted via `saved(...)`).
   - **`const`** — strictly immutable constants enforced at runtime.

---

## 2. Architecture Overview

```mermaid
flowchart LR
    A["ARX Source (.arx Files)"] --> B["Lexer & Recursive-Descent Parser"]
    B --> C["Unified ARX AST + Source-Map"]
    C --> D["Blueprint Compiler"]
    C --> E["Sandboxed Script & OOP Runtime"]
    D --> F["Arqify Visual Canvas & Published Web"]
    E --> G["Reactive State Store & Live Console (std)"]
    F -->|"Lossless Decompiler + AST Source-Map"| A
    G <--> F
```

---

## 3. Lexical Structure

### 3.1 Comments
- Single-line comments begin with `//` and terminate at the end of the line.
- Multi-line block comments are enclosed between `/*` and `*/`.

### 3.2 Reserved Keywords & Directives
- **Directives:** `@state`, `@auto`, `@computed`, `@when`, `@watch`, `@every`, `@interval`, `@timeout`, `@tokens`, `@theme`, `@model`, `@design`, `@video`, `@tablet`, `@mobile`, `@desktop`, `@hover`
- **Core Language Keywords:** `const`, `fn`, `return`, `if`, `else`, `switch`, `case`, `default`, `for`, `in`, `of`, `while`, `do`, `break`, `continue`, `try`, `catch`, `finally`, `throw`
- **OOP Keywords:** `model`, `class`, `extends`, `override`, `super`, `implements`, `enum`, `static`, `private`
- **UI & Module Keywords:** `interface`, `component`, `use`, `import`, `from`, `each`, `when`, `slot`, `scene`, `audio`
- **Built-in I/O:** `std`, `std.log`, `std.warn`, `std.error`, `std.clear`, `print`

### 3.3 Operators & Punctuators
- **Arithmetic:** `+`, `-`, `*`, `/`, `%`, `**`
- **Assignment & Update:** `=`, `+=`, `-=`, `*=`, `/=`, `%=`, `++`, `--`
- **Comparison:** `==`, `===`, `!=`, `!==`, `<`, `<=`, `>`, `>=`
- **Logical & Nullish:** `&&`, `||`, `!`, `??`, `?.`, `? :`
- **Structural:** `=>`, `|>`, `->`, `..` (inclusive range), `...` (spread / rest)

---

## 4. Formal EBNF Syntax Grammar (Core Subset)

```ebnf
Program         = { TopLevelItem } ;

TopLevelItem    = ImportDecl
                | TokensDecl
                | StateDecl
                | ComputedDecl
                | WatchDecl
                | TimerDecl
                | EnumDecl
                | ModelDecl
                | FunctionDecl
                | ComponentDecl
                | InterfaceDecl
                | ScriptStmt
                | UiNode ;

StateDecl       = "@state" Ident [ ":" TypeRef ] "=" ( "saved" "(" Expr ")" | Expr ) ;
ConstDecl       = "const" ( Ident | ObjectPattern | ArrayPattern ) [ ":" TypeRef ] "=" Expr ;

EnumDecl        = "enum" Ident "{" [ EnumMember { "," EnumMember } ] "}" ;
EnumMember      = Ident [ "=" ( String | Number ) ] ;

ModelDecl       = ( "model" | "@model" | "class" ) Ident [ "(" ParamList ")" ]
                  [ "extends" Ident [ "(" ExprList ")" ] ]
                  [ "implements" Ident { "," Ident } ]
                  "{" { ModelMember } "}" ;

ModelMember     = [ "static" ] [ "private" ] [ "override" ]
                  ( "fn" Ident "(" ParamList ")" ( "=>" Expr | Block )
                  | Ident [ ":" TypeRef ] "=" Expr ) ;

FunctionDecl    = "fn" Ident "(" [ ParamList ] [ "..." Ident ] ")"
                  ( "=>" Expr | ScriptBlock ) ;

IfStmt          = "if" Cond ( ScriptBlock | ScriptStmt )
                  [ "else" ( IfStmt | ScriptBlock | ScriptStmt ) ] ;

SwitchStmt      = "switch" Cond "{" { ( "case" Expr ":" | "default" ":" ) { ScriptStmt } } "}" ;
WhileStmt       = "while" Cond ScriptBlock ;
DoWhileStmt     = "do" ScriptBlock "while" Cond ;
ForStmt         = "for" ( "(" [ ScriptStmt ] [ Expr ] [ ScriptStmt ] ")"
                        | "(" [ "const" ] Ident ( "of" | "in" ) Expr ")"
                        | Ident ( "of" | "in" ) Expr ) ScriptBlock ;

TryStmt         = "try" ScriptBlock
                  [ "catch" [ "(" Ident ")" ] ScriptBlock ]
                  [ "finally" ScriptBlock ] ;

UiNode          = "<" TagName { Prop } ( "/>" | ">" { UiNode | Text | TernaryUi } "</" TagName ">" ) ;
```

---

## 5. Type System & Mutability Model

ARX supports six core runtime value types: `string`, `number`, `boolean`, `array`, `object`, and `null`, with optional static annotations (`@state count: number = 0`).

| Binding | Mutability | Scope | Persistence |
| :--- | :--- | :--- | :--- |
| `@state x = v` | Mutable (Reactive) | Global / Module | Optional via `saved(v)` |
| `const x = v` | Strictly Immutable | Lexical Block | Memory only |
| `for (i = 0; ...)` | Mutable Loop Variable | Loop Scope | Memory only |

Attempting to reassign a `const` binding raises a catchable runtime error:
`TypeError: Cannot reassign constant '<name>'`.

---

## 6. Object-Oriented Programming (`model` & `class`)

ARX treats **`model`** (and `@model`) as its primary domain-modeling keyword and **`class`** as a 100% first-class alias compiling to the identical `ArxModelDecl` AST representation.

- **Primary Constructors & Defaults:** `model Product(name, price = 100)` binds constructor arguments directly onto instance fields with automatic default fallback.
- **Plain Reactive Serialization:** Instances serialize as JSON-safe objects (`{ "__model": "Product", "name": "...", "price": 100 }`), making them natively compatible with reactive UI interpolation (`{{item.name}}`, `{{item.label()}}`) and `saved(...)` persistence.
- **Single Inheritance:** `extends Parent(arg1, arg2)` constructs parent fields first, supports method polymorphism via `override fn`, and invokes parent implementations via `super.<method>(...)`.
- **Static & Private Encapsulation:** `static` fields/methods attach to the model constructor (`Vault.version`, `Vault.info()`), while `private` fields are readable/mutable only inside model methods and throw an encapsulation error on external access.
- **Enums:** `enum Status { Draft, Published, Archived }` defines immutable named constant namespaces.

---

## 7. Workspace Architecture & Bidirectional AST Sync

An ARX project uses deterministic, convention-based file organization:

| Path | Role |
| :--- | :--- |
| `app.arx` | Root application entry, global `@state`, and primary `/` interface |
| `canvas.arx` | Lazy free-canvas layer for elements positioned outside any `<interface>` (automatically excluded from published production sites) |
| `interfaces/**/*.arx` | File-based routes (e.g., `interfaces/product/[slug]/page.arx` -> `/product/:slug`) |
| `components/**/*.arx` | Auto-discovered reusable shared components |
| `tokens.arx` | Centralized `@tokens` design tokens compiled to CSS custom properties |

### Deterministic AST Source-Map
During compilation, every UI node records its exact `(file, startLine, endLine, tag)` entry in the `sourceMap`. When a user selects, drags, resizes, or restyles a node on the visual canvas, the decompiler patches only the exact AST span without disturbing unrelated formatting, comments, or sibling nodes.

---

## 8. Runtime Safety & Resource Limits

Every ARX program executes inside a sandboxed AST runtime with the following invariants:

1. **No Dynamic Code Evaluation:** `eval()`, `new Function()`, and arbitrary script injection are strictly absent from the compiler and runtime.
2. **Prototype Pollution Immunity:** Keys `__proto__`, `constructor`, and `prototype` are universally rejected across object literals, member access, spread, destructuring, and state mutations.
3. **Bounded Execution:** All loops (`while`, `do...while`, `for`, `range`) enforce a hard ceiling of `2,000` iterations; recursive function and method calls enforce a hard depth cap (`32` for script functions, `12` for model calls, `8` for inheritance chains).
4. **Input & Markup Sanitization:** Untrusted SVG/HTML markup strips `<script>`, `<foreignObject>`, inline `on*` handlers, and `javascript:`/`data:text/html` URIs.
5. **Network & SSRF Safety:** `fetch(...)` and URL bindings block loopback, private RFC1918 ranges, cloud metadata IPs, and unsafe URI schemes.

---

## 9. Standard Output (`std`) & Built-in Standard Library

- **Console I/O:** `std(...)`, `std.log(...)`, `print(...)`, `std.warn(...)`, `std.error(...)`, `std.clear()` emit structured entries to the Live Console store without triggering unhandled framework error overlays.
- **Higher-Order Array Methods:** `.map()`, `.filter()`, `.find()`, `.reduce()`, `.includes()`, `.indexOf()`, `.join()`, `.slice()`, `.push()`, `.pop()`, `.reverse()`, `.length`.
- **Built-in Pure Helpers:** Date/time (`formatDate`, `date.*`), Math (`round`, `abs`, `min`, `max`, `clamp`, `formatNumber`, `formatCurrency`), String (`upper`, `lower`, `trim`, `regexTest`, `regexReplace`), and Validation (`isEmail`, `isUrl`, `isEmpty`, `minLength`, `isNumber`).

---

## 10. Conformance & Versioning

ARX follows Semantic Versioning (`MAJOR.MINOR.PATCH`). This `1.0.0` specification is verified against the official ARX Conformance Test Suite (`29/29` test suites and `123/123` interactive Playground conformance lessons).
