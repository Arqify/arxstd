import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import indexPkg from '../dist/index.js';
import buildPkg from '../dist/buildModule.js';
import projPkg from '../dist/projectCommands.js';
const { tokenizeArx } = indexPkg;
const { buildArxProduction } = buildPkg;
const { checkArxProject } = projPkg;

function makeTmpProject(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arxstd-v15-'));
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, 'utf8');
  }
  return dir;
}

test('arxstd v1.5.0 compiles ENAFTECH minimal reproduction natively (components, imports, multiline state, dynamic src, onKeyEnter, styles)', () => {
  const dir = makeTmpProject({
    'components/Card.arx': 'component Card(code) {\n  <h2 onClick={hits = code}>COMPONENT_OK {{code}}</h2>\n}\n',
    'data/products.arx': `@state products = [\n  {\n    name: "Acer",\n    image: "/assets/p.svg"\n  }\n]\n`,
    'styles/theme.arx': '<style>\n  .probe { color: #123456; }\n</style>\n',
    'app.arx': `
import Card from "./components/Card.arx"
import "./data/products.arx"
import "./styles/theme.arx"

@state query = ""
@state hits = 0
fn submit() { hits += 1 }

<interface route="/" title="Probe">
  <Card code={3} />
  <p class="probe">{{products[0].name}}</p>
  <img src="{{products[0].image}}" />
  <input bind={query} onKeyEnter={submit()} />
  <button onClick={submit()}>Search</button>
  <p>{{hits}}</p>
</interface>
`,
  });

  try {
    const chk = checkArxProject(dir);
    assert.equal(chk.ok, true, chk.report);
    assert.equal(chk.errorCount, 0);

    const built = buildArxProduction({ projectDir: dir });
    assert.equal(built.ok, true, built.error);

    const html = fs.readFileSync(path.join(built.outDir, 'index.html'), 'utf8');
    const css = fs.readFileSync(path.join(built.outDir, 'styles.min.css'), 'utf8');
    const js = fs.readFileSync(path.join(built.outDir, 'app.min.js'), 'utf8');

    // Component expanded (not stripped) with prop substituted
    assert.match(html, /COMPONENT_OK 3/);
    assert.doesNotMatch(html, /<Card\b/);
    // Dynamic image src compiled to reactive data-arx-attr-src (not literal {{...}})
    assert.match(html, /data-arx-attr-src="\{\{products\[0\]\.image\}\}"/);
    assert.doesNotMatch(html, /\ssrc="\{\{/);
    // onKeyEnter compiled to data-arx-key-enter
    assert.match(html, /data-arx-key-enter="/);
    // Imported .arx <style> included in styles.min.css
    assert.match(css, /\.probe\{color:#123456\}/);
    // Multiline @state preserved completely in app.min.js (valid JS syntax!)
    assert.match(js, /let products\s*=\s*\[\s*\{/);
    assert.match(js, /"Acer"/);
    assert.doesNotMatch(js, /let products=\[;/);
    // Verify generated app.min.js parses as valid JS without SyntaxError
    new Function(js);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('arx check and arx build fail with hard error on nonexistent import', () => {
  const dir = makeTmpProject({
    'app.arx': 'import Ghost from "./components/DoesNotExist.arx"\n<interface route="/" title="Broken"><p>Hi</p></interface>\n',
  });
  try {
    const chk = checkArxProject(dir);
    assert.equal(chk.ok, false);
    assert.ok(chk.errorCount >= 1);
    assert.match(chk.report, /module_not_found/);

    const built = buildArxProduction({ projectDir: dir });
    assert.equal(built.ok, false);
    assert.match(built.error ?? '', /module_not_found/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('tokenizeArx handles Unicode whitespace (U+3000, U+00A0) instantaneously without hanging', () => {
  const t0 = Date.now();
  const res = tokenizeArx('<p>Hello\u3000World\u00A0Test</p>');
  const elapsed = Date.now() - t0;
  assert.equal(res.diagnostics.length, 0);
  assert.ok(elapsed < 100, `Expected <100ms, took ${elapsed}ms`);
});
