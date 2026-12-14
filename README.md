# ARX Standard (`@arqify/arxstd` v1.3)

[![CI](https://github.com/Arqify/arxstd/actions/workflows/ci.yml/badge.svg)](https://github.com/Arqify/arxstd/actions/workflows/ci.yml)
[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.25095206.svg)](https://doi.org/10.5281/zenodo.25095206)
[![License: MIT](https://img.shields.io/badge/License-MIT-black.svg)](./LICENSE)

Official CLI, lexer, parser, standalone AST runtime, localhost live-reload dev server, compressed SPA/SSG production bundler, and Zero-Trust Local MCP server for the **ARX Programming & Interface Language (v1.3)** by **Arqify**.

> **Project Status:** Active v1.3 release with **0 runtime dependencies**, 53 automated test suites (language, OOP, CLI, SPA/SSG build, `.env` leak guard, fuzz, and security limits).

- **Website:** [arqify.com](https://arqify.com)
- **Official Docs & CLI Guide:** [docs.arqify.com](https://docs.arqify.com) · [Installation & CLI](https://docs.arqify.com/installation-cli)
- **Download Arqify Desktop:** [arqify.com/download](https://arqify.com/download)
- **VS Code Extension:** [`Arqify.arx-language`](https://marketplace.visualstudio.com/items?itemName=Arqify.arx-language)
- **Compare ARX vs Figma, Next.js, Webflow & Framer:** [arqify.com/compare](https://arqify.com/compare)
- **Live Playground:** [arqify.com/playground](https://arqify.com/playground)
- **Technical Whitepaper (Zenodo DOI):** [10.5281/zenodo.25095206](https://doi.org/10.5281/zenodo.25095206)

---

## Quickstart (Zero Install Required)

Create a new ARX project immediately with the interactive wizard:

```bash
npx @arqify/arxstd my-app
```

Or pass flags directly for instant scaffolding:

```bash
npx @arqify/arxstd my-app --web       # Multi-page SPA & SSG web app
npx @arqify/arxstd my-game --game     # 2D game (@every loop + @onKey)
npx @arqify/arxstd my-reel --video    # 60fps @video motion timeline
npx @arqify/arxstd my-deck --slide    # Interactive slide deck
```

Choose your syntax (`--tag` or `--declarative`), CSS styling (`--clx`, `--inline`, or `--tokens`), and optional Local AI MCP config (`.mcp.json` + `AGENTS.md`).

---

## Global CLI Installation (`std` / `arx` / `arxstd`)

```bash
npm install -g @arqify/arxstd
```

Once installed, both `std` and `arx` commands work identically:

```bash
std dev                  # Start localhost dev server with SSE live auto-reload (requires .config.std)
std build                # Compile minified SPA/SSG dist/, assets/, and _redirects
std start                # Serve production dist/ locally
std init                 # Initialize .config.std in an existing folder
std check                # Run Zero-Trust syntax & diagnostic checks
std repl                 # Interactive ARX terminal
std run app.arx          # Execute an ARX script directly
std -e "std(20 + 6)"     # Evaluate a one-line expression
std mcp --dir ./projects # Start offline Zero-Trust Local MCP server (stdio JSON-RPC 2.0)
std update --check       # Check npm for newer @arqify/arxstd releases
std update               # Update global CLI to latest version
```

---

## Key Features (v1.3)

- **Multi-Route SPA + SSG Bundler (`std build`):** Compiles `<interface route="/">`, `<interface route="/about">`, and dynamic `/item/:id` routes into minified `index.html`, pre-rendered route directories, `styles.min.css`, `app.min.js` (~2-5 kB gzip), `_redirects`, and `assets/`.
- **Localhost Dev Server (`std dev`):** Boots in ~10ms with file watching, SSE live reload, dark error overlay, and strict `.config.std` project verification.
- **Zero-Trust `.env` Secret Leak Guard:** Only `ARX_PUBLIC_*` keys enter client bundles. Referencing private keys like `STRIPE_SECRET_KEY` in client UI blocks `std build` automatically.
- **2D Games & Interactive Apps:** Built-in `@every(110ms)` loops, `@onKey("ArrowUp", "w")` keyboard directives, full `Math.*` API, and nested 2D array/object writes (`grid[y][x] = 9`).
- **Complete Language Core:** `@state`, immutable `const`, `let`, `fn`, `async fn`, `model` / `class`, `extends`, `override`, `super`, `static`, `private`, `enum`, `try / catch / finally`, `??`, `?.`, `|>`, plus complete Array, String, Object, and Number methods.
- **Hardened Sandboxed Execution:** Zero `eval()` / `new Function()` in the core AST runtime, prototype-pollution guards (`__proto__`, `constructor`, `prototype`), and bounded loop/recursion/memory limits.

---

## VS Code Extension & Arqify Desktop

Install the official VS Code extension for syntax highlighting, custom `.arx` file icons, and IntelliSense:

```bash
code --install-extension Arqify.arx-language
```

Open any folder created by `npx @arqify/arxstd` in **[Arqify Desktop](https://arqify.com/download)** for live two-way visual canvas editing, motion timelines, and design system tools.

---

## Development & Verification

```bash
npm install
npm run typecheck
npm test
npm run build
```

## License

MIT License © 2026 Arqify. See [LICENSE](./LICENSE).
