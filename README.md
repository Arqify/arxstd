# arxstd (`@arqify/arxstd` v1.5.1)

[![CI](https://github.com/Arqify/arxstd/actions/workflows/ci.yml/badge.svg)](https://github.com/Arqify/arxstd/actions/workflows/ci.yml)
[![Version](https://img.shields.io/badge/version-1.5.1-black.svg)](https://github.com/Arqify/arxstd/releases)
[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.25095206.svg)](https://doi.org/10.5281/zenodo.25095206)
[![License: MIT](https://img.shields.io/badge/License-MIT-black.svg)](./LICENSE)

Official CLI, lexer, parser, standalone AST runtime, localhost live-reload dev server, compressed SPA/SSG production bundler, and Zero-Trust Local MCP server for the **ARX Programming & Interface Language (v1.5.1)** by **Arqify**.

> **Project Status:** Active **v1.5.1** release with **0 runtime dependencies** and **57 automated tests** (language core, OOP, CLI, module graph resolution, component expansion, SPA/SSG build, `.env` leak guard, fuzz, and security limits).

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
std check                # Run Zero-Trust module graph, syntax & diagnostic checks (fails on missing imports)
std repl                 # Interactive ARX terminal
std run app.arx          # Execute an ARX script directly
std -e "std(20 + 6)"     # Evaluate a one-line expression
std mcp --dir ./projects # Start offline Zero-Trust Local MCP server (stdio JSON-RPC 2.0)
std update --check       # Check npm for newer @arqify/arxstd releases
std update               # Update global CLI to latest version
```

---

## Built-In Package Manager (`std add`) & Official Libraries

Install official zero-dependency ARX libraries with SHA-256 lockfile verification (no `node_modules` bloat):

```bash
std packages                                       # List all official libraries
std add std_motion std_font std_icon std_commerce  # Install for web & e-commerce
std add std_video_fx std_website                   # Install video FX & web helpers
std remove std_video_fx                            # Remove a package
```

| Package | Purpose |
| :--- | :--- |
| **`std_motion`** | 100+ GSAP-inspired effects (`to()`, `fromTo()`, `scrollReveal()`, 60fps `parallax()`, chained `timeline()`) |
| **`std_material_icons`** | 3,000+ crisp Material Symbols/Icons with automatic hydration |
| **`std_lucide`** | 1,500+ Lucide SVG icons with automatic hydration and local SVG support |
| **`std_font`** | Zero-config font loader (`std_font.load`, `std_font.apply`) with local `@font-face` & CSS variables |
| **`std_commerce`** | Persistent cart, coupons, price formatting, and live catalog filtering |
| **`std_video_fx`** | Special effects & transitions for `@video` (`fade`, `zoomIn`, `blurIn`, `kineticPop`, `colorGrade`, `vignette`) |
| **`std_website`** | Smooth scroll, clipboard copy, architectural toasts, and dynamic SEO meta tags |

---

## Key Features (v1.5.1)

- **Recursive Module Graph & Auto-Discovery (`v1.5`):** Resolves `import` graphs recursively across `app.arx`, `components/`, `data/`, `styles/`, and `interfaces/`. Auto-loads `styles/*.{arx,css,scss,sass}`, `data/*.arx`, and `interfaces/*.arx` so Canvas, Preview, `arx dev`, and `arx build` produce identical output.
- **Native Component & Slot Expansion (`v1.5`):** Expands self-closing and paired components (`<Card code={3} />`, `<Layout>...</Layout>`) with prop substitution (including inside event handlers) and `<slot />` forwarding.
- **Multiline `@state`, Reactive Attributes & Events (`v1.5`):** Preserves complete multiline arrays/objects in `@state`, compiles dynamic `src="{{...}}"`, `href`, `alt`, `title`, `placeholder`, `value`, and `aria-label` bindings, and natively wires `onClick`, `onKeyEnter`, `onKeyEscape`, `onKeyDown`, `onInput`, `onChange`, and `onSubmit`.
- **Strict Hard-Error Validation (`std check` & `std build`):** Fails with clear file/line diagnostics on missing imports (`module_not_found`) or lexer errors while stripping `<style>` blocks before ARX lexing so CSS combinators (such as `~`) pass cleanly.
- **Tag & Brace Syntax Compiler (`v1.4`):** Supports both `<interface>` tag syntax and functional brace syntax (`interface "/" "Title" { ... }`), preserving `class`/`clx`, `hover`, `@tablet`/`@mobile` responsive styles, inline `<style>` blocks, `data:image/...` `url()` preservation during CSS minification, and `<svg svgCode="..." />`.
- **Multi-Route SPA + SSG Bundler (`std build`):** Compiles `<interface route="/">`, `<interface route="/about">`, and dynamic `/item/:id` routes into minified `index.html`, pre-rendered route directories, `styles.min.css`, `app.min.js`, `_redirects`, and `assets/`.
- **Localhost Dev Server (`std dev`):** Boots in ~10ms with file watching, SSE live reload, dark error overlay, and strict `.config.std` project verification.
- **Zero-Trust `.env` Secret Leak Guard:** Only `ARX_PUBLIC_*` keys enter client bundles. Referencing private keys like `STRIPE_SECRET_KEY` in client UI blocks `std build` automatically.
- **2D Games & Interactive Apps:** Built-in `@every(110ms)` loops, `@onKey("ArrowUp", "w")` keyboard directives, full `Math.*` API, and nested 2D array/object writes (`grid[y][x] = 9`).
- **Complete Language Core:** `@state`, immutable `const`, `let`, `fn`, `async fn`, `model` / `class`, `extends`, `override`, `super`, `static`, `private`, `enum`, `try / catch / finally`, `??`, `?.`, `|>`, Unicode whitespace safety (`U+3000`, `U+00A0`), plus complete Array, String, Object, and Number methods.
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
