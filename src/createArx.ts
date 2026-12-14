#!/usr/bin/env node
import { createArxProject } from './projectCommands';
import type { ArxProjectTemplate } from './projectTemplates';

function readFlagValue(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx >= 0 && idx + 1 < args.length) return args[idx + 1];
  return undefined;
}

function main(): void {
  const argv = process.argv.slice(2);
  const first = argv[0];
  if (!first || first === '--help' || first === '-h' || first === 'help') {
    console.log(`create-arx v1.3 (@arqify/arxstd)

Usage:
  npm create arx <project-name> [-- --web | --game | --video]
  create-arx <project-name> [--web | --game | --video] [--dir <path>]
`);
    return;
  }

  const name = first === 'new' || first === 'create' ? (argv[1] ?? '') : first;
  const dirFlag = readFlagValue(argv, '--dir');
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
  console.log(`Next: cd ${name} && arx check`);
}

main();
