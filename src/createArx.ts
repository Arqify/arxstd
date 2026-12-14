#!/usr/bin/env node
import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { createArxProject } from './projectCommands';
import type { ArxCssStyle, ArxProjectTemplate, ArxSyntaxStyle } from './projectTemplates';
import { getInstalledCliVersion } from './updateCommand';

function readFlagValue(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx >= 0 && idx + 1 < args.length) return args[idx + 1];
  return undefined;
}

function printBanner(): void {
  const ver = getInstalledCliVersion();
  const art = `
   █████╗ ██████╗ ██╗  ██╗
  ██╔══██╗██╔══██╗╚██╗██╔╝
  ███████║██████╔╝ ╚███╔╝
  ██╔══██║██╔══██╗ ██╔██╗
  ██║  ██║██║  ██║██╔╝ ██╗
  ╚═╝  ╚═╝╚═╝  ╚═╝╚═╝  ╚═╝  create-arx-app v${ver}
`;
  console.log(process.stdout.isTTY ? `\x1b[1m\x1b[37m${art}\x1b[0m` : art);
}

function parseTemplateFlag(argv: string[]): ArxProjectTemplate | null {
  if (argv.includes('--video')) return 'video';
  if (argv.includes('--game')) return 'game';
  if (argv.includes('--slide')) return 'slide';
  if (argv.includes('--web') || argv.includes('--app')) return 'web';
  return null;
}

function parseSyntaxFlag(argv: string[]): ArxSyntaxStyle | null {
  if (argv.includes('--declarative')) return 'declarative';
  if (argv.includes('--tag')) return 'tag';
  return null;
}

function parseStylingFlag(argv: string[]): ArxCssStyle | null {
  if (argv.includes('--inline')) return 'inline';
  if (argv.includes('--tokens')) return 'tokens';
  if (argv.includes('--clx')) return 'clx';
  return null;
}

async function runInteractiveWizard(argv: string[]): Promise<void> {
  printBanner();
  const dirFlag = readFlagValue(argv, '--dir');
  const positionalName = argv.find((a) => !a.startsWith('-') && a !== 'new' && a !== 'create') ?? '';
  const skipPrompts = argv.includes('--yes') || argv.includes('-y') || (!process.stdin.isTTY && Boolean(positionalName));

  let name = positionalName;
  let template: ArxProjectTemplate | null = parseTemplateFlag(argv);
  let syntax: ArxSyntaxStyle | null = parseSyntaxFlag(argv);
  let styling: ArxCssStyle | null = parseStylingFlag(argv);
  let includeMcp = !argv.includes('--no-mcp');

  if (!skipPrompts && process.stdin.isTTY) {
    const rl = createInterface({ input, output });
    try {
      if (!name) {
        const ans = (await rl.question('? What is your project named? (my-arx-app): ')).trim();
        name = ans || 'my-arx-app';
      }
      if (!template) {
        console.log('\n? What are you building?');
        console.log('  1) Web App (SPA + SSG routing)');
        console.log('  2) 2D Game (@every loop + @onKey)');
        console.log('  3) Motion Video (@video timeline)');
        console.log('  4) Slide Deck (Interactive presentation)');
        const ans = (await rl.question('  Choose [1-4] (default 1): ')).trim();
        template = ans === '2' ? 'game' : ans === '3' ? 'video' : ans === '4' ? 'slide' : 'web';
      }
      if (!syntax && (template === 'web' || template === 'slide')) {
        console.log('\n? Preferred ARX syntax style?');
        console.log('  1) Tag Syntax (<div style={...}>) [Recommended]');
        console.log('  2) Declarative Syntax (box(style={...}) { ... })');
        const ans = (await rl.question('  Choose [1-2] (default 1): ')).trim();
        syntax = ans === '2' ? 'declarative' : 'tag';
      }
      if (!styling && template === 'web') {
        console.log('\n? Preferred CSS styling approach?');
        console.log('  1) Utility Classes (clx / className) [Recommended]');
        console.log('  2) Inline Style Objects (style={...})');
        console.log('  3) Design Tokens (@tokens + CSS variables)');
        const ans = (await rl.question('  Choose [1-3] (default 1): ')).trim();
        styling = ans === '2' ? 'inline' : ans === '3' ? 'tokens' : 'clx';
      }
      if (!argv.includes('--no-mcp')) {
        const mcpAns = (await rl.question('\n? Include AI Local MCP config (.mcp.json + AGENTS.md)? (Y/n): ')).trim().toLowerCase();
        includeMcp = mcpAns !== 'n' && mcpAns !== 'no';
      }
    } finally {
      rl.close();
    }
  }

  const finalName = name || 'my-arx-app';
  const finalTemplate: ArxProjectTemplate = template ?? 'web';
  const finalSyntax: ArxSyntaxStyle = syntax ?? 'tag';
  const finalStyling: ArxCssStyle = styling ?? 'clx';

  const res = createArxProject({
    name: finalName,
    template: finalTemplate,
    syntax: finalSyntax,
    styling: finalStyling,
    includeMcp,
    workspaceDir: dirFlag,
  });

  if (!res.ok) {
    console.error(`\nError: ${res.error}`);
    process.exit(1);
  }

  console.log(`\nCreated ARX project "${finalName}" at: ${res.projectDir}`);
  console.log(`  Scope:   ${finalTemplate} | Syntax: ${finalSyntax} | Styling: ${finalStyling}`);
  console.log(`  Files:   ${res.files.join(', ')}`);
  console.log(`\nNext steps:`);
  console.log(`  cd ${finalName}`);
  console.log(`  std dev`);
  console.log(`  std build\n`);
}

function main(): void {
  const argv = process.argv.slice(2);
  if (argv.includes('--help') || argv.includes('-h') || argv[0] === 'help') {
    printBanner();
    console.log(`Usage:
  npx create-arx-app@latest [project-name] [options]
  create-arx-app [project-name] [options]

Options:
  --web | --app        Web App starter (SPA + SSG)
  --game               2D Game starter (@every + @onKey)
  --video              Motion Video starter (@video)
  --slide              Interactive Slide Deck starter
  --tag                Use Tag syntax (<div ...>)
  --declarative        Use Declarative syntax (box(...) { ... })
  --clx                Use utility classes (clx / className)
  --inline             Use inline style objects
  --tokens             Use @tokens design variables
  --no-mcp             Skip .mcp.json generation
  --dir <path>         Target workspace directory
  --yes, -y            Skip interactive prompts and use defaults
`);
    return;
  }

  void runInteractiveWizard(argv);
}

main();
