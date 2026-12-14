import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { buildArxProduction } from '../src/buildModule';
import { startArxDevServer } from '../src/devServer';
import { addArxPackages, removeArxPackage } from '../src/packageManager';
import { handleLocalMcpRequest } from '../src/localMcpServer';
import { checkArxProject, createArxProject, deleteArxProject, listArxProjects } from '../src/projectCommands';
import { validateProjectName } from '../src/projectSecurity';
import { evalReplLine } from '../src/repl';
import { compareSemver, getInstalledCliVersion } from '../src/updateCommand';
import { runArx } from '../src/runtime';

test('ARX v1.3 runtime supports Math.*, nested 2D grid/object writes, block lambdas, for-let-of, splice/fill, and static refs', () => {
  const res = runArx(`
@state grid = [[0, 0, 0], [0, 1, 0]]
@state player = { hp: 100, pos: { x: 10, y: 20 } }
@state enemies = [{ id: 1, hp: 50 }]
grid[1][2] = 9
player.pos.x += 5
enemies[0].hp -= 20

let nums = [10, 20, 10]
let sum = 0
nums.forEach(n => { sum += n })
let removed = nums.splice(1, 1, 99)

let total = 0
for (let c of [10, 25, 15]) { total += c }

class Entity(name) {
  static engine = "ARX-2D"
  static info() => "Engine: " + Entity.engine
}

std("grid:", grid[1][2], "pos:", player.pos.x, "enemy:", enemies[0].hp)
std("arr:", sum, removed[0], nums.join(","), "banana".lastIndexOf("a"), "Hi".concat(" ", "ARX"))
std("for:", total, "math:", Math.floor(4.9), Math.sqrt(25), Math.PI.toFixed(2), "static:", Entity.info())
`);
  assert.equal(res.ok, true, res.error);
  assert.deepEqual(
    res.output.map((o) => o.message),
    [
      'grid: 9 pos: 15 enemy: 30',
      'arr: 40 20 10,99,10 5 Hi ARX',
      'for: 50 math: 4 5 3.14 static: Engine: ARX-2D',
    ],
  );
});

test('ARX global CLI & Local MCP securely create, check, list, and delete projects', () => {
  assert.equal(validateProjectName('../escape').ok, false);
  assert.equal(validateProjectName('CON').ok, false);

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'arxstd-cli-'));
  try {
    for (const tpl of ['web', 'game', 'video'] as const) {
      const created = createArxProject({ name: `app-${tpl}`, template: tpl, workspaceDir: tmpRoot });
      assert.equal(created.ok, true, created.error);
      const checked = checkArxProject(created.projectDir);
      assert.equal(checked.ok, true, checked.report);
    }

    assert.equal(listArxProjects(tmpRoot).length, 3);
    assert.equal(deleteArxProject({ name: 'app-web', workspaceDir: tmpRoot, force: false }).ok, false);
    assert.equal(deleteArxProject({ name: 'app-web', workspaceDir: tmpRoot, force: true }).ok, true);

    const createViaMcp = handleLocalMcpRequest(
      {
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: { name: 'arx_local_create_project', arguments: { name: 'mcp-game', template: 'game' } },
      },
      tmpRoot,
    ) as { result: { content: Array<{ text: string }> } };
    assert.equal(JSON.parse(createViaMcp.result.content[0].text).ok, true);

    const delViaMcp = handleLocalMcpRequest(
      {
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/call',
        params: { name: 'arx_local_delete_project', arguments: { name: 'mcp-game', confirmName: 'mcp-game' } },
      },
      tmpRoot,
    ) as { result: { content: Array<{ text: string }> } };
    assert.equal(JSON.parse(delViaMcp.result.content[0].text).ok, true);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('ARX Interactive REPL persists variables across lines and auto-prints expressions', () => {
  const history: string[] = [];
  assert.equal(evalReplLine('@state x = 10', history).ok, true);
  assert.equal(evalReplLine('x += 5', history).ok, true);
  const exprRes = evalReplLine('x * 2', history);
  assert.equal(exprRes.ok, true);
  assert.deepEqual(exprRes.lines, ['30']);
  const mathRes = evalReplLine('Math.sqrt(81)', history);
  assert.equal(mathRes.ok, true);
  assert.deepEqual(mathRes.lines, ['9']);
});

test('ARX Production Build Module generates minified index.html, styles.min.css, and app.min.js with gzip stats', () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'arx-build-test-'));
  try {
    const created = createArxProject({ name: 'rabbit-prod', template: 'game', workspaceDir: tmpRoot });
    assert.equal(created.ok, true, created.error);

    const built = buildArxProduction({ projectDir: created.projectDir, outDir: 'dist' });
    assert.equal(built.ok, true, built.error);
    assert.equal(built.files.length, 3);
    assert.ok(built.totalBytes > 200);
    assert.ok(built.totalGzipBytes > 100 && built.totalGzipBytes < built.totalBytes);

    const html = fs.readFileSync(path.join(built.outDir, 'index.html'), 'utf8');
    const css = fs.readFileSync(path.join(built.outDir, 'styles.min.css'), 'utf8');
    const js = fs.readFileSync(path.join(built.outDir, 'app.min.js'), 'utf8');

    assert.ok(html.includes('<!DOCTYPE html>') && html.includes('./app.min.js') && html.includes('./styles.min.css'));
    assert.ok(css.includes('--brand:#111111') && !css.includes('\n'));
    assert.ok(js.includes('stepGame') && js.includes('setInterval'));
    assert.doesNotThrow(() => new Function(js));

    // Security: block path traversal in outDir
    const unsafe = buildArxProduction({ projectDir: created.projectDir, outDir: '../escape-dist' });
    assert.equal(unsafe.ok, false);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('ARX Multi-Route SPA/SSG, assets bundling, .env leak guard, and std dev server', async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'arx-spa-test-'));
  try {
    const created = createArxProject({ name: 'shop-spa', template: 'web', workspaceDir: tmpRoot });
    assert.equal(created.ok, true, created.error);

    // Add asset + .env (public + private)
    fs.mkdirSync(path.join(created.projectDir, 'assets'), { recursive: true });
    fs.writeFileSync(path.join(created.projectDir, 'assets', 'logo.svg'), '<svg></svg>', 'utf8');
    fs.writeFileSync(
      path.join(created.projectDir, '.env'),
      'ARX_PUBLIC_STORE=ArqifyShop\nSTRIPE_SECRET_KEY=sk_live_secret_123\n',
      'utf8',
    );

    // 1. Secret Leak Guard blocks private env in client UI
    fs.writeFileSync(
      path.join(created.projectDir, 'app.arx'),
      '@state k = env("STRIPE_SECRET_KEY")\n<interface route="/" title="Leak"><p>{{k}}</p></interface>',
      'utf8',
    );
    const leaked = buildArxProduction({ projectDir: created.projectDir, outDir: 'dist' });
    assert.equal(leaked.ok, false);
    assert.ok(leaked.error?.includes('STRIPE_SECRET_KEY'));

    // 2. Valid Multi-Route SPA + ARX_PUBLIC_STORE
    fs.writeFileSync(
      path.join(created.projectDir, 'app.arx'),
      `@state storeName = env("ARX_PUBLIC_STORE")
<interface route="/" title="Home">
  <box><h1>{{storeName}}</h1><a href="/about">About</a></box>
</interface>
<interface route="/about" title="About Page">
  <box><h1>About {{storeName}}</h1><button onClick={() => navigate("/")}>Back</button></box>
</interface>`,
      'utf8',
    );
    const built = buildArxProduction({ projectDir: created.projectDir, outDir: 'dist' });
    assert.equal(built.ok, true, built.error);
    assert.deepEqual(built.routes, ['/', '/about']);
    assert.ok(fs.existsSync(path.join(built.outDir, 'about', 'index.html')));
    assert.ok(fs.existsSync(path.join(built.outDir, '_redirects')));
    assert.ok(fs.existsSync(path.join(built.outDir, 'assets', 'logo.svg')));

    const js = fs.readFileSync(path.join(built.outDir, 'app.min.js'), 'utf8');
    assert.ok(js.includes('ArqifyShop'));
    assert.ok(!js.includes('sk_live_secret_123'));
    assert.doesNotThrow(() => new Function(js));

    // 3. std dev server serves / and /about with live reload SSE script
    const running = await startArxDevServer({ projectDir: created.projectDir, port: 4512 });
    try {
      const resHome = await fetch(running.url + '/');
      assert.equal(resHome.status, 200);
      const htmlHome = await resHome.text();
      assert.ok(htmlHome.includes('/__arx_hmr'));

      const resAbout = await fetch(running.url + '/about');
      assert.equal(resAbout.status, 200);
      const htmlAbout = await resAbout.text();
      assert.ok(htmlAbout.includes('About Page'));

      const resAsset = await fetch(running.url + '/assets/logo.svg');
      assert.equal(resAsset.status, 200);
    } finally {
      running.close();
    }
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('ARX CLI update helper compares semver versions accurately', () => {
  assert.equal(compareSemver('1.3.1', '1.3.0'), 1);
  assert.equal(compareSemver('1.3.0', '1.3.0'), 0);
  assert.equal(compareSemver('1.2.9', '1.3.0'), -1);
  assert.equal(compareSemver('2.0.0', '1.9.9'), 1);
  assert.match(getInstalledCliVersion(), /^\d+\.\d+\.\d+/);
});

test('ARX std dev refuses to start when .config.std is missing', async () => {
  const emptyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'arx-noconfig-'));
  try {
    await assert.rejects(
      () => startArxDevServer({ projectDir: emptyDir, port: 4519 }),
      /No \.config\.std found/i,
    );
  } finally {
    fs.rmSync(emptyDir, { recursive: true, force: true });
  }
});

test('ARX built-in package manager installs, SHA-256 verifies, bundles, and removes std_* libraries', () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'arx-pkg-test-'));
  try {
    const created = createArxProject({ name: 'motion-shop', template: 'web', workspaceDir: tmpRoot });
    assert.equal(created.ok, true, created.error);

    const added = addArxPackages(
      ['std_motion', 'std_font', 'std_lucide', 'std_material_icons', 'std_commerce', 'std_video_fx', 'std_website'],
      created.projectDir,
    );
    assert.equal(added.ok, true, added.error);
    assert.equal(added.installed.length, 7);
    assert.ok(fs.existsSync(path.join(created.projectDir, '.arx_packages', 'lock.json')));
    assert.ok(fs.existsSync(path.join(created.projectDir, '.arx_packages', 'std_motion', 'manifest.json')));
    assert.ok(fs.existsSync(path.join(created.projectDir, '.arx_packages', 'std_motion', 'README.md')));

    const cfg = fs.readFileSync(path.join(created.projectDir, '.config.std'), 'utf8');
    assert.ok(cfg.includes('std_motion') && cfg.includes('std_material_icons') && cfg.includes('std_lucide'));

    const built = buildArxProduction({ projectDir: created.projectDir, outDir: 'dist' });
    assert.equal(built.ok, true, built.error);

    const js = fs.readFileSync(path.join(built.outDir, 'app.min.js'), 'utf8');
    assert.ok(js.includes('std_motion') && js.includes('scrollReveal') && js.includes('tilt3d'));
    assert.ok(js.includes('std_font') && js.includes('std_lucide') && js.includes('std_material_icons'));
    assert.ok(js.includes('std_commerce') && js.includes('std_video_fx') && js.includes('std_website'));
    assert.doesNotThrow(() => new Function(js));

    const removed = removeArxPackage('std_video_fx', created.projectDir);
    assert.equal(removed.ok, true, removed.error);
    assert.equal(fs.existsSync(path.join(created.projectDir, '.arx_packages', 'std_video_fx')), false);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
