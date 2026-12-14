export type ArxProjectTemplate = 'web' | 'game' | 'video' | 'slide';
export type ArxSyntaxStyle = 'tag' | 'declarative';
export type ArxCssStyle = 'clx' | 'inline' | 'tokens';

export interface ArxTemplateOptions {
  syntax?: ArxSyntaxStyle;
  styling?: ArxCssStyle;
  includeMcp?: boolean;
}

export function buildArxProjectFiles(
  projectName: string,
  template: ArxProjectTemplate,
  options: ArxTemplateOptions = {},
): Record<string, string> {
  const syntax: ArxSyntaxStyle = options.syntax ?? 'tag';
  const styling: ArxCssStyle = options.styling ?? 'clx';
  const mode = template === 'video' ? 'motion' : template === 'slide' ? 'slide' : 'website';

  const configContent = [
    `name = "${projectName}"`,
    `mode = "${mode}"`,
    `template = "${template}"`,
    'entry = "app.arx"',
    `syntax = "${syntax}"`,
    `styling = "${styling}"`,
    'version = "1.3"',
    '',
  ].join('\n');

  const tokensContent = `@tokens {
  brand: "#111111",
  surface: "#F3F3F3",
  muted: "#707070",
  radius: "4px"
}
`;

  const agentsContent = `# ${projectName} (ARX v1.3 Project)

- Entry file: \`app.arx\`
- Design tokens: \`tokens.arx\`
- Reusable components: \`components/\`
- Routes/Pages: \`interfaces/\`
- Run \`arx check\` to validate all ARX files with Zero-Trust diagnostics.
- NEVER hardcode API keys or secrets; use \`{{secret.API_KEY}}\` and \`.env\`.
`;

  const envContent = '# Local ARX environment secrets (never commit real secrets)\n# API_KEY=\n';

  const appContent =
    template === 'video'
      ? buildVideoStarter(projectName)
      : template === 'game'
        ? buildGameStarter(projectName)
        : template === 'slide'
          ? buildSlideStarter(projectName)
          : buildWebStarter(projectName, syntax, styling);

  const pkgJson = JSON.stringify(
    {
      name: projectName.toLowerCase().replace(/[^a-z0-9-_]/g, '-'),
      private: true,
      scripts: {
        dev: 'std dev',
        build: 'std build',
        start: 'std start',
        check: 'std check',
      },
      devDependencies: {
        '@arqify/arxstd': '^1.3.0',
      },
    },
    null,
    2,
  );

  const files: Record<string, string> = {
    '.config.std': configContent,
    '.env': envContent,
    'package.json': `${pkgJson}\n`,
    'AGENTS.md': agentsContent,
    'tokens.arx': tokensContent,
    'app.arx': appContent,
  };

  if (options.includeMcp) {
    files['.mcp.json'] = `${JSON.stringify(
      {
        mcpServers: {
          'arx-local': {
            command: 'arx',
            args: ['mcp', '--dir', '.'],
          },
        },
      },
      null,
      2,
    )}\n`;
  }

  if (template === 'web') {
    files['components/Header.arx'] = `component Header(title = "${projectName}") {
  <header className="w-full px-8 py-4 bg-white border-b border-[#ebebeb] flex flex-row items-center justify-between">
    <span className="text-base font-bold tracking-tight text-[#111111]">{{title}}</span>
    <nav className="flex flex-row items-center gap-6">
      <a href="#features" className="text-sm text-[#707070] hover:text-black">Features</a>
      <a href="#contact" className="text-sm text-[#707070] hover:text-black">Contact</a>
    </nav>
  </header>
}
`;
  }

  return files;
}

function buildWebStarter(
  projectName: string,
  syntax: ArxSyntaxStyle,
  styling: ArxCssStyle,
): string {
  if (syntax === 'declarative') {
    return `import "./tokens.arx"

@state count = 0

interface "/" "${projectName}" (style={ minHeight: "100vh", backgroundColor: "#ffffff", color: "#111111", padding: "64px 32px" }) {
  box(style={ maxWidth: "720px", display: "flex", flexDirection: "column", gap: "20px" }) {
    h1("${projectName}", style={ fontSize: "48px", fontWeight: "600", letterSpacing: "-0.03em", margin: "0px" })
    p("Built with ARX declarative syntax (${styling} styling).", style={ fontSize: "16px", color: "#707070", margin: "0px" })
    button(
      "Clicked {{count}} times",
      style={ width: "fit-content", padding: "12px 24px", borderRadius: "999px", backgroundColor: "#111111", color: "#ffffff", cursor: "pointer" },
      onClick => count += 1
    )
  }
}
`;
  }

  if (styling === 'inline' || styling === 'tokens') {
    const bg = styling === 'tokens' ? 'var(--brand)' : '#111111';
    const muted = styling === 'tokens' ? 'var(--muted)' : '#707070';
    return `import "./tokens.arx"

@state count = 0

<interface route="/" title="${projectName}">
  <section style={ minHeight: "100vh", padding: "64px 32px", backgroundColor: "#ffffff", color: "#111111", display: "flex", flexDirection: "column", gap: "20px" }>
    <h1 style={ margin: "0px", fontSize: "48px", fontWeight: "600", letterSpacing: "-0.03em" }>${projectName}</h1>
    <p style={ margin: "0px", fontSize: "16px", color: "${muted}", maxWidth: "560px" }>Built code-first with ARX (${styling} styling). Run std dev for live reload.</p>
    <button
      style={ width: "fit-content", padding: "12px 24px", borderRadius: "999px", backgroundColor: "${bg}", color: "#ffffff", fontSize: "14px", fontWeight: "500", cursor: "pointer" }
      onClick={() => { count += 1; std("Clicks:", count) }}
    >
      Clicked {{count}} times
    </button>
  </section>
</interface>
`;
  }

  return `import "./tokens.arx"
import Header from "./components/Header.arx"

@state count = 0

<interface route="/" title="${projectName}">
  <Header title="${projectName}" />
  <section className="w-full px-8 py-20 bg-white flex flex-col items-start gap-6">
    <h1 className="text-5xl font-semibold tracking-tight text-[#111111]">${projectName}</h1>
    <p className="text-base text-[#707070] max-w-xl">Built code-first with ARX. Edit app.arx or open this folder in Arqify Desktop.</p>
    <div className="flex flex-row items-center gap-3">
      <button
        className="px-6 py-3 rounded-full bg-[#111111] text-white text-sm font-medium cursor-pointer"
        onClick={() => { count += 1; std("Clicks:", count) }}
      >
        Clicked {{count}} times
      </button>
    </div>
  </section>
</interface>
`;
}

function buildSlideStarter(projectName: string): string {
  return `import "./tokens.arx"

@state slide = 1
@state totalSlides = 3

fn nextSlide() {
  if (slide < totalSlides) slide += 1
}

fn prevSlide() {
  if (slide > 1) slide -= 1
}

@onKey("ArrowRight", " ") {
  nextSlide()
}

@onKey("ArrowLeft") {
  prevSlide()
}

<interface route="/" title="${projectName} - Slide Deck">
  <box style={ minHeight: "100vh", backgroundColor: "#0a0a0a", color: "#ffffff", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "48px 56px" }>
    <box style={ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "13px", color: "#a3a3a3" }>
      <span>${projectName}</span>
      <span>Slide {{slide}} / {{totalSlides}}</span>
    </box>
    <box style={ maxWidth: "780px", display: "flex", flexDirection: "column", gap: "20px" }>
      <when condition={slide == 1}>
        <h1 style={ margin: "0px", fontSize: "64px", fontWeight: "500", letterSpacing: "-0.04em" }>${projectName}</h1>
        <p style={ margin: "0px", fontSize: "20px", color: "#a3a3a3" }>Interactive ARX presentation deck. Press Arrow Right or Space to advance.</p>
      </when>
      <when condition={slide == 2}>
        <h1 style={ margin: "0px", fontSize: "56px", fontWeight: "500", letterSpacing: "-0.04em" }>One Language. Every Medium.</h1>
        <p style={ margin: "0px", fontSize: "20px", color: "#a3a3a3" }>Build websites, 2D games, motion videos, and slide decks from a single local .arx file.</p>
      </when>
      <when condition={slide == 3}>
        <h1 style={ margin: "0px", fontSize: "56px", fontWeight: "500", letterSpacing: "-0.04em" }>Ship Anywhere.</h1>
        <p style={ margin: "0px", fontSize: "20px", color: "#a3a3a3" }>Run std build to compile a compressed dist/ folder ready for any browser.</p>
      </when>
    </box>
    <box style={ display: "flex", gap: "12px" }>
      <button style={ padding: "10px 20px", borderRadius: "999px", backgroundColor: "#1f1f1f", color: "#ffffff", cursor: "pointer" } onClick={() => prevSlide()}>Previous</button>
      <button style={ padding: "10px 20px", borderRadius: "999px", backgroundColor: "#ffffff", color: "#0a0a0a", fontWeight: "600", cursor: "pointer" } onClick={() => nextSlide()}>Next Slide</button>
    </box>
  </box>
</interface>
`;
}

function buildGameStarter(projectName: string): string {
  return `// ${projectName} - ARX 2D Game Starter
@state rx = 2
@state ry = 2
@state cx = 5
@state cy = 2
@state dir = "RIGHT"
@state score = 0
@state running = false

async fn stepGame() {
  if (!running) return
  if (dir == "RIGHT") rx = (rx + 1) % 8
  if (dir == "LEFT") rx = (rx + 7) % 8
  if (dir == "DOWN") ry = (ry + 1) % 6
  if (dir == "UP") ry = (ry + 5) % 6
  if (rx == cx && ry == cy) {
    score += 10
    cx = Math.floor(Math.random() * 8)
    cy = Math.floor(Math.random() * 6)
    std("Score:", score)
  }
}

@every(300ms, "game_loop") {
  stepGame()
}

<interface route="/" title="${projectName}">
  <div className="p-6 bg-[#111412] text-white flex flex-col items-center gap-4 min-h-screen">
    <div style={ width: "384px", display: "flex", flexDirection: "row", alignItems: "center", justifyContent: "space-between" }>
      <h1 className="text-lg font-bold">${projectName} (Score: {{score}})</h1>
      <button
        className="px-4 py-1.5 rounded bg-[#22c55e] text-[#052e16] text-xs font-bold cursor-pointer"
        onClick={() => { running = !running }}
      >
        {{running ? "Pause" : "Play"}}
      </button>
    </div>
    <div style={ position: "relative", width: "384px", height: "288px", backgroundColor: "#4d7c0f", border: "4px solid #78350f", borderRadius: "4px", overflow: "hidden" }>
      <div style={ position: "absolute", left: "{{cx * 48 + 8}}px", top: "{{cy * 48 + 8}}px", width: "32px", height: "32px", borderRadius: "9999px", backgroundColor: "#f97316" } />
      <div style={ position: "absolute", left: "{{rx * 48 + 6}}px", top: "{{ry * 48 + 6}}px", width: "36px", height: "36px", borderRadius: "6px", backgroundColor: "#ffffff", border: "2px solid #1c1917" } />
    </div>
  </div>
</interface>
`;
}

function buildVideoStarter(projectName: string): string {
  return `@video "${projectName}" (1080x1920, fps=60, duration=6s)

scene(0s..3s, bg="#0a0a0a", transition="fade", transitionMs=400) {
  h1("${projectName}", style={ fontSize: "88px", fontWeight: "700", color: "#ffffff", textAlign: "center" })
    |> animate(0s..0.7s, ease="easeOut", opacity: 0->1, y: 40->0, scale: 0.92->1)
    |> animate(2.4s..3s, ease="easeIn", opacity: 1->0)
}

scene(3s..6s, bg="#ffffff", transition="slide", transitionMs=400) {
  h1("Built with ARX.", style={ fontSize: "84px", fontWeight: "700", color: "#111111", textAlign: "center" })
    |> effect("typing", 3.2s..4.8s)
}
`;
}
