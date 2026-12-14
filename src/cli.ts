#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildArxProduction } from './buildModule';
import { startArxDevServer, startArxProdServer } from './devServer';
import { startLocalArxMcpStdio } from './localMcpServer';
import { addArxPackages, listInstalledArxPackages, removeArxPackage } from './packageManager';
import {
  checkArxProject,
  createArxProject,
  deleteArxProject,
  initArxProjectConfig,
  listArxProjects,
} from './projectCommands';
import type { ArxProjectTemplate } from './projectTemplates';
import { startArxRepl } from './repl';
import { runArx } from './runtime';
import { getInstalledCliVersion, runCliUpdate } from './updateCommand';

function readFlagValue(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx >= 0 && idx + 1 < args.length) return args[idx + 1];
  return undefined;
}

const ARX_BANNER = `
   █████╗ ██████╗ ██╗  ██╗
  ██╔══██╗██╔══██╗╚██╗██╔╝
  ███████║██████╔╝ ╚███╔╝
  ██╔══██║██╔══██╗ ██╔██╗
  ██║  ██║██║  ██║██╔╝ ██╗
  ╚═╝  ╚═╝╚═╝  ╚═╝╚═╝  ╚═╝  v1.3.0
`;

function printBanner(): void {
  if (process.stdout.isTTY) {
    console.log(`\x1b[1m\x1b[37m${ARX_BANNER}\x1b[0m`);
  } else {
    console.log(ARX_BANNER);
  }
}

function printCommandHelp(topic?: string): void {
  if (topic === 'new' || topic === 'create') {
    console.log(`arx new - Create a new native local ARX project

Usage:
  arx new <name> [--web | --game | --video] [--dir <workspace>]
  std new <name> [--web | --game | --video] [--dir <workspace>]

Templates:
  --web     Web app with <interface>, <div>, className, @tokens, and components/ (default)
  --game    2D game starter with @every loop, Math.*, and reactive board
  --video   Multi-scene @video motion timeline starter (1080x1920, 60fps)

Examples:
  arx new my-shop --web
  arx new pixel-rabbit --game --dir G:\\Projects
  arx new launch-reel --video
`);
    return;
  }
  if (topic === 'mcp') {
    console.log(`arx mcp - Start Zero-Trust offline Local MCP server (stdio JSON-RPC 2.0)

Usage:
  arx mcp [--dir <workspace>]

MCP Client Config (Claude Desktop / Cursor / Antigravity):
  {
    "mcpServers": {
      "arx-local": {
        "command": "arx",
        "args": ["mcp", "--dir", "G:\\\\Projects"]
      }
    }
  }
`);
    return;
  }
  printBanner();
  console.log(`  Unified ARX Language Runtime, Project Manager & Zero-Trust Local MCP (@arqify/arxstd)

USAGE
  arx <command> [options]
  std <command> [options]

COMMANDS
  <file.arx>                          Run an ARX script file directly
  run <file.arx>                      Run an ARX script file (alias for direct run)
  repl                                Start interactive ARX terminal (write & run code live)
  -e "<code>"                         Evaluate a one-line ARX expression/script
  new <name> [flags]                  Create a new local ARX project (alias: create)
  init [dir]                          Create .config.std in an existing folder
  add <pkg...> [--dir <path>]         Install ARX packages from registry (e.g. std add std_motion)
  remove <pkg> [--dir <path>]         Remove an installed ARX package
  packages [--dir <path>]             Show installed packages & browse registry URL (alias: pkg)
  dev [projectDir] [--port <n>]       Start localhost dev server with live auto-reload (requires .config.std)
  build [projectDir] [--out <dir>]    Build compressed SPA/SSG bundle + assets + .env guard
  start [projectDir] [--port <n>]     Serve compiled production dist/ locally
  check [projectDir | file.arx]       Validate ARX syntax and Zero-Trust diagnostics
  list [--dir <path>]                 List verified ARX projects in workspace (alias: ls)
  delete <name> --yes [--dir <path>]  Safely delete a verified ARX project (alias: rm)
  mcp [--dir <path>]                  Start offline Zero-Trust Local MCP server
  update [--check] [--force]          Check for and install the latest ARX CLI from npm (alias: upgrade)
  info                                Show package, runtime, and environment details
  help [command]                      Show help for CLI or a specific command (new, mcp)

TEMPLATES (for 'arx new')
  --web                               Website & App starter (default)
  --game                              2D Game starter (@every loop + Math.*)
  --video                             Motion Video starter (@video + scenes + animate)

GLOBAL FLAGS
  --dir <path>                        Target workspace directory (defaults to current folder)
  --yes, -y                           Confirm destructive operations (required for delete)
  --version, -v                       Print CLI version
  --help, -h                          Print help message

EXAMPLES
  arx new my-app --web
  arx new rabbit-game --game --dir G:\\Projects
  arx check G:\\Projects\\rabbit-game
  arx list --dir G:\\Projects
  arx rm my-app --yes

DOCS & ECOSYSTEM
  Docs:       https://docs.arqify.com
  Playground: https://arqify.com/docs/playground
  Desktop:    https://arqify.com/download
  Package:    @arqify/arxstd (MIT)
`);
}

function main(): void {
  const argv = process.argv.slice(2);
  const cmd = argv[0];
  const dirFlag = readFlagValue(argv, '--dir');

  if (!cmd || cmd === 'help' || cmd === '--help' || cmd === '-h') {
    printCommandHelp(cmd === 'help' ? argv[1] : undefined);
    return;
  }

  if (cmd === 'info') {
    printBanner();
    console.log(`Package:  @arqify/arxstd v1.3.0
Commands: arx, std, create-arx
Runtime:  Node ${process.version} (${process.platform}/${process.arch})
CWD:      ${process.cwd()}
Docs:     https://docs.arqify.com
Desktop:  https://arqify.com/download`);
    return;
  }

  if (cmd === '--version' || cmd === '-v') {
    console.log(`arx ${getInstalledCliVersion()} (@arqify/arxstd)`);
    return;
  }

  if (cmd === 'update' || cmd === 'upgrade') {
    const checkOnly = argv.includes('--check');
    const force = argv.includes('--force') || argv.includes('-f');
    void runCliUpdate({ checkOnly, force }).then((code) => {
      if (code !== 0) process.exit(code);
    });
    return;
  }

  if (cmd === 'new' || cmd === 'create') {
    const name = argv[1] ?? '';
    const template: ArxProjectTemplate = argv.includes('--video')
      ? 'video'
      : argv.includes('--game')
        ? 'game'
        : 'web';
    const res = createArxProject({ name, template, workspaceDir: dirFlag });
    if (!res.ok) {
      console.error(`Error: ${res.error}`);
      process.exit(1);
    }
    console.log(`Created ARX (${template}) project at: ${res.projectDir}`);
    console.log(`Files: ${res.files.join(', ')}`);
    return;
  }

  if (cmd === 'delete' || cmd === 'rm') {
    const name = argv[1] ?? '';
    const force = argv.includes('--yes') || argv.includes('-y');
    const res = deleteArxProject({ name, workspaceDir: dirFlag, force });
    if (!res.ok) {
      console.error(`Error: ${res.error}`);
      process.exit(1);
    }
    console.log(`Deleted ARX project: ${res.projectDir}`);
    return;
  }

  if (cmd === 'list' || cmd === 'ls') {
    const projects = listArxProjects(dirFlag);
    if (projects.length === 0) {
      console.log('No verified ARX projects found in workspace.');
      return;
    }
    for (const p of projects) {
      console.log(`- ${p.name} [${p.mode}] (${p.arxFileCount} .arx files) -> ${p.path}`);
    }
    return;
  }

  if (cmd === 'packages' || cmd === 'pkg') {
    const installed = listInstalledArxPackages(dirFlag);
    if (installed.length === 0) {
      console.log('No ARX packages installed in this project yet.');
    } else {
      console.log('Installed ARX packages:');
      for (const p of installed) {
        console.log(`  - ${p.id}@${p.version}`);
      }
    }
    console.log('\nBrowse all packages: https://arqify.com/packages');
    console.log('Install a package:   std add <package-name>\n');
    return;
  }

  if (cmd === 'add' || cmd === 'install') {
    const pkgNames = argv.slice(1).filter((a, i, arr) => !a.startsWith('-') && arr[i - 1] !== '--dir');
    const res = addArxPackages(pkgNames, dirFlag);
    if (!res.ok) {
      console.error(`Error: ${res.error}`);
      process.exit(1);
    }
    console.log(`Installed ARX package(s): ${res.installed.join(', ')}`);
    console.log('Verified with SHA-256 lockfile (.arx_packages/lock.json) and synced to .config.std.');
    return;
  }

  if (cmd === 'remove' || cmd === 'uninstall') {
    const pkgName = argv[1] ?? '';
    const res = removeArxPackage(pkgName, dirFlag);
    if (!res.ok) {
      console.error(`Error: ${res.error}`);
      process.exit(1);
    }
    console.log(`Removed ARX package: ${res.installed.join(', ')}`);
    return;
  }

  if (cmd === 'init') {
    const target = argv[1] && !argv[1].startsWith('--') ? argv[1] : dirFlag;
    const res = initArxProjectConfig(target);
    if (!res.ok) {
      console.error(`Error: ${res.error}`);
      process.exit(1);
    }
    console.log(`Initialized ARX project config: ${res.configPath}`);
    return;
  }

  if (cmd === 'dev') {
    const target = argv[1] && !argv[1].startsWith('--') ? argv[1] : dirFlag;
    const portRaw = readFlagValue(argv, '--port') ?? readFlagValue(argv, '-p');
    const port = portRaw ? Number.parseInt(portRaw, 10) : 3000;
    void startArxDevServer({
      projectDir: target,
      port: Number.isFinite(port) && port > 0 ? port : 3000,
    }).catch((err: unknown) => {
      console.error(`Dev server failed: ${err instanceof Error ? err.message : String(err)}`);
      process.exit(1);
    });
    return;
  }

  if (cmd === 'start') {
    const target = argv[1] && !argv[1].startsWith('--') ? argv[1] : dirFlag;
    const portRaw = readFlagValue(argv, '--port') ?? readFlagValue(argv, '-p');
    const outFlag = readFlagValue(argv, '--out');
    const port = portRaw ? Number.parseInt(portRaw, 10) : 3000;
    void startArxProdServer({
      projectDir: target,
      outDir: outFlag,
      port: Number.isFinite(port) && port > 0 ? port : 3000,
    }).catch((err: unknown) => {
      console.error(`Start server failed: ${err instanceof Error ? err.message : String(err)}`);
      process.exit(1);
    });
    return;
  }

  if (cmd === 'build') {
    const target = argv[1] && !argv[1].startsWith('--') ? argv[1] : dirFlag;
    const outFlag = readFlagValue(argv, '--out');
    const res = buildArxProduction({ projectDir: target, outDir: outFlag });
    if (!res.ok) {
      console.error(`Build failed: ${res.error}`);
      process.exit(1);
    }
    console.log(`ARX Production Build complete -> ${res.outDir}`);
    if (res.routes.length > 0) {
      console.log(`  Routes: ${res.routes.join(', ')}`);
    }
    for (const f of res.files) {
      console.log(`  ${f.name.padEnd(18)} ${(f.bytes / 1024).toFixed(2)} kB | gzip: ${(f.gzipBytes / 1024).toFixed(2)} kB`);
    }
    console.log(`  Total: ${(res.totalBytes / 1024).toFixed(2)} kB (gzip: ${(res.totalGzipBytes / 1024).toFixed(2)} kB)`);
    return;
  }

  if (cmd === 'check') {
    const target = argv[1] && !argv[1].startsWith('--') ? argv[1] : dirFlag;
    const res = checkArxProject(target);
    console.log(res.report);
    if (!res.ok) process.exit(1);
    return;
  }

  if (cmd === 'repl' || cmd === '-i') {
    startArxRepl(ARX_BANNER);
    return;
  }

  if (cmd === '-e' || cmd === '--eval') {
    const code = argv[1] ?? '';
    if (!code) {
      console.error('Error: Provide ARX code after -e, e.g. arx -e "std(20 + 6)"');
      process.exit(1);
    }
    const result = runArx(code);
    for (const entry of result.output) {
      const prefix = entry.level === 'warn' ? '[warn] ' : entry.level === 'error' ? '[error] ' : '';
      console.log(`${prefix}${entry.message}`);
    }
    if (!result.ok) process.exit(1);
    return;
  }

  if (cmd === 'run') {
    const fileArg = argv[1];
    if (!fileArg) {
      console.error('Error: Provide a .arx file path, e.g. arx run app.arx');
      process.exit(1);
    }
    const source = readFileSync(resolve(fileArg), 'utf8');
    const result = runArx(source);
    for (const entry of result.output) {
      const prefix = entry.level === 'warn' ? '[warn] ' : entry.level === 'error' ? '[error] ' : '';
      console.log(`${prefix}${entry.message}`);
    }
    if (!result.ok) process.exit(1);
    return;
  }

  if (cmd === 'mcp') {
    startLocalArxMcpStdio(dirFlag);
    return;
  }

  // Default: run .arx file directly
  const source = readFileSync(resolve(cmd), 'utf8');
  const result = runArx(source);
  for (const entry of result.output) {
    const prefix = entry.level === 'warn' ? '[warn] ' : entry.level === 'error' ? '[error] ' : '';
    console.log(`${prefix}${entry.message}`);
  }
  if (!result.ok) process.exit(1);
}

main();
