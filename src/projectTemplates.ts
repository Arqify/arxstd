export type ArxProjectTemplate = 'web' | 'game' | 'video';

export function buildArxProjectFiles(
  projectName: string,
  template: ArxProjectTemplate,
): Record<string, string> {
  const mode = template === 'video' ? 'motion' : 'website';

  const configContent = [
    `name = "${projectName}"`,
    `mode = "${mode}"`,
    `template = "${template}"`,
    'entry = "app.arx"',
    'syntax = "tag"',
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
        : buildWebStarter(projectName);

  const files: Record<string, string> = {
    '.config': configContent,
    '.env': envContent,
    'AGENTS.md': agentsContent,
    'tokens.arx': tokensContent,
    'app.arx': appContent,
  };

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

function buildWebStarter(projectName: string): string {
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
