#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { startLocalArxMcpStdio } from './localMcpServer';
import {
  checkArxProject,
  createArxProject,
  deleteArxProject,
  listArxProjects,
} from './projectCommands';
import type { ArxProjectTemplate } from './projectTemplates';
import { runArx } from './runtime';

function readFlagValue(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx >= 0 && idx + 1 < args.length) return args[idx + 1];
  return undefined;
}

function printHelp(): void {
  console.log(`ARX CLI v1.3 (@arqify/arxstd) - Zero-Trust Language Runtime, Project Manager & Local MCP

Usage:
  arx <file.arx>                                        Run an ARX script file
  arx create <name> [--web | --game | --video] [--dir <path>]
  arx delete <name> --yes [--dir <path>]                Safely delete a verified ARX project
  arx list [--dir <path>]                               List ARX projects in workspace
  arx check [projectDir | file.arx]                     Validate ARX syntax & diagnostics
  arx mcp [--dir <path>]                                Start offline Zero-Trust Local MCP server
  arx --version                                         Show ARX CLI version
`);
}

function main(): void {
  const argv = process.argv.slice(2);
  const cmd = argv[0];
  const dirFlag = readFlagValue(argv, '--dir');

  if (!cmd || cmd === 'help' || cmd === '--help' || cmd === '-h') {
    printHelp();
    return;
  }

  if (cmd === '--version' || cmd === '-v') {
    console.log('arx 1.3.0 (@arqify/arxstd)');
    return;
  }

  if (cmd === 'create') {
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

  if (cmd === 'delete') {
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

  if (cmd === 'list') {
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

  if (cmd === 'check') {
    const target = argv[1] && !argv[1].startsWith('--') ? argv[1] : dirFlag;
    const res = checkArxProject(target);
    console.log(res.report);
    if (!res.ok) process.exit(1);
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
