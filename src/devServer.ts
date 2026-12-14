import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { buildArxProduction } from './buildModule';
import { escapeHtml } from './buildMinifier';
import { ARX_CONFIG_FILENAME, hasStdProjectConfig, resolveSafeWorkspaceRoot } from './projectSecurity';
import { getInstalledCliVersion } from './updateCommand';

function formatMissingConfigMessage(projectDir: string): string {
  return [
    `No ${ARX_CONFIG_FILENAME} found in: ${projectDir}`,
    'Server not started. This folder is not configured as an ARX project.',
    '',
    'Configure this folder or start a new project:',
    '  std init                        Create .config.std in this folder',
    '  create-arx-app                  Start interactive project wizard',
    '  std new my-app --web            Create a new ARX project',
  ].join('\n');
}

function printDevBanner(): void {
  const ver = getInstalledCliVersion();
  const art = `
   █████╗ ██████╗ ██╗  ██╗
  ██╔══██╗██╔══██╗╚██╗██╔╝
  ███████║██████╔╝ ╚███╔╝
  ██╔══██║██╔══██╗ ██╔██╗
  ██║  ██║██║  ██║██╔╝ ██╗
  ╚═╝  ╚═╝╚═╝  ╚═╝╚═╝  ╚═╝  v${ver} (@arqify/arxstd)
`;
  if (process.stdout.isTTY) {
    console.log(`\x1b[1m\x1b[37m${art}\x1b[0m`);
  } else {
    console.log(art);
  }
}

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.mp4': 'video/mp4',
  '.txt': 'text/plain; charset=utf-8',
};

function renderErrorOverlay(errorText: string): string {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>ARX Dev Error</title></head>
<body style="margin:0;font-family:Inter,system-ui,sans-serif;background:#111;color:#fff;padding:32px">
<div style="max-width:720px;margin:0 auto;border:1px solid #333;border-radius:6px;padding:24px;background:#18181b">
<h2 style="margin:0 0 12px;color:#f87171;font-size:18px">ARX Build Error</h2>
<pre style="white-space:pre-wrap;font-size:13px;line-height:1.6;color:#e4e4e7;margin:0">${escapeHtml(errorText)}</pre>
</div>
<script>(function(){var es=new EventSource("/__arx_hmr");es.onmessage=function(e){if(e.data==="reload")location.reload();};})();</script>
</body></html>`;
}

function resolveServedFile(rootDir: string, reqPath: string): string | null {
  const cleanPath = decodeURIComponent(reqPath.split('?')[0] || '/').replace(/\\/g, '/');
  const rel = cleanPath.replace(/^\/+/, '');
  const candidate = path.resolve(rootDir, rel);
  const rootResolved = path.resolve(rootDir);
  if (candidate !== rootResolved && !candidate.startsWith(rootResolved + path.sep)) {
    return null;
  }
  if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
    return candidate;
  }
  const indexInside = path.join(candidate, 'index.html');
  if (fs.existsSync(indexInside) && fs.statSync(indexInside).isFile()) {
    return indexInside;
  }
  const fallback = path.join(rootResolved, 'index.html');
  return fs.existsSync(fallback) ? fallback : null;
}

function sendFileResponse(res: http.ServerResponse, filePath: string, isDev: boolean): void {
  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_TYPES[ext] ?? 'application/octet-stream';
  res.writeHead(200, {
    'Content-Type': mime,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': isDev ? 'no-store' : ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable',
  });
  fs.createReadStream(filePath).pipe(res);
}

export interface ArxServerOptions {
  projectDir?: string;
  port?: number;
  host?: string;
}

export interface RunningArxServer {
  server: http.Server;
  url: string;
  close: () => void;
}

export function startArxDevServer(options: ArxServerOptions = {}): Promise<RunningArxServer> {
  const projectDir = resolveSafeWorkspaceRoot(options.projectDir);
  if (!hasStdProjectConfig(projectDir)) {
    return Promise.reject(new Error(formatMissingConfigMessage(projectDir)));
  }
  const host = options.host || '127.0.0.1';
  const startPort = options.port ?? 3000;
  const devOutRel = '.arx-dev';
  const devOutDir = path.join(projectDir, devOutRel);

  let lastError: string | null = null;
  let lastRoutes: string[] = [];
  let initialMs = 0;
  const clients = new Set<http.ServerResponse>();

  const rebuild = (reason: string): void => {
    const t0 = Date.now();
    const res = buildArxProduction({ projectDir, outDir: devOutRel, devMode: true });
    const ms = Date.now() - t0;
    if (reason === 'initial') initialMs = ms;
    if (!res.ok) {
      lastError = res.error ?? 'Unknown build error';
      console.error(`[arx dev] Build error (${reason}): ${lastError}`);
    } else {
      lastError = null;
      lastRoutes = res.routes;
      if (reason !== 'initial') {
        console.log(`[arx dev] Rebuilt in ${ms}ms (${res.routes.length} route${res.routes.length === 1 ? '' : 's'}) [${reason}]`);
      }
    }
    for (const client of clients) {
      client.write('data: reload\n\n');
    }
  };

  rebuild('initial');

  const server = http.createServer((req, res) => {
    const reqUrl = req.url || '/';
    if (reqUrl.startsWith('/__arx_hmr')) {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      });
      res.write('data: connected\n\n');
      clients.add(res);
      req.on('close', () => clients.delete(res));
      return;
    }

    if (lastError) {
      res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(renderErrorOverlay(lastError));
      return;
    }

    const served = resolveServedFile(devOutDir, reqUrl);
    if (!served) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
      return;
    }
    sendFileResponse(res, served, true);
  });

  const watchers: fs.FSWatcher[] = [];
  let debounceTimer: NodeJS.Timeout | null = null;
  const scheduleRebuild = (filename: string) => {
    if (filename.startsWith('.arx-dev') || filename.startsWith('dist')) return;
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => rebuild(`changed: ${filename}`), 120);
  };

  const watchTargets = [projectDir, path.join(projectDir, 'interfaces'), path.join(projectDir, 'assets')];
  for (const dir of watchTargets) {
    if (fs.existsSync(dir) && fs.statSync(dir).isDirectory()) {
      try {
        const w = fs.watch(dir, (_evt, fname) => {
          if (fname) scheduleRebuild(String(fname));
        });
        watchers.push(w);
      } catch {
        // Ignore watch errors on unsupported FS
      }
    }
  }

  return new Promise((resolvePromise, rejectPromise) => {
    let port = startPort;
    const tryListen = () => {
      server.once('error', (err: NodeJS.ErrnoException) => {
        if (err.code === 'EADDRINUSE' && port < startPort + 20) {
          port += 1;
          tryListen();
        } else {
          rejectPromise(err);
        }
      });
      server.listen(port, host, () => {
        const url = `http://localhost:${port}`;
        printDevBanner();
        console.log(`  Local:    ${url}`);
        console.log(`  Routes:   ${lastRoutes.length > 0 ? lastRoutes.join(', ') : '/'}`);
        console.log(`  Ready:    in ${initialMs}ms (live reload enabled)`);
        console.log(`  Watching: ${projectDir}`);
        console.log('  Press Ctrl+C to stop.\n');
        resolvePromise({
          server,
          url,
          close: () => {
            if (debounceTimer) clearTimeout(debounceTimer);
            for (const w of watchers) w.close();
            for (const c of clients) c.end();
            clients.clear();
            server.close();
          },
        });
      });
    };
    tryListen();
  });
}

export function startArxProdServer(options: ArxServerOptions & { outDir?: string } = {}): Promise<RunningArxServer> {
  const projectDir = resolveSafeWorkspaceRoot(options.projectDir);
  if (!hasStdProjectConfig(projectDir)) {
    return Promise.reject(new Error(formatMissingConfigMessage(projectDir)));
  }
  const distDir = path.resolve(projectDir, options.outDir?.trim() || 'dist');
  if (!fs.existsSync(path.join(distDir, 'index.html'))) {
    return Promise.reject(new Error(`No production build found at ${distDir}. Run 'std build' or 'arx build' first.`));
  }
  const host = options.host || '127.0.0.1';
  const startPort = options.port ?? 3000;

  const server = http.createServer((req, res) => {
    const served = resolveServedFile(distDir, req.url || '/');
    if (!served) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
      return;
    }
    sendFileResponse(res, served, false);
  });

  return new Promise((resolvePromise, rejectPromise) => {
    let port = startPort;
    const tryListen = () => {
      server.once('error', (err: NodeJS.ErrnoException) => {
        if (err.code === 'EADDRINUSE' && port < startPort + 20) {
          port += 1;
          tryListen();
        } else {
          rejectPromise(err);
        }
      });
      server.listen(port, host, () => {
        const url = `http://localhost:${port}`;
        printDevBanner();
        console.log(`  Mode:     Production`);
        console.log(`  Local:    ${url}`);
        console.log(`  Serving:  ${distDir}\n`);
        resolvePromise({
          server,
          url,
          close: () => server.close(),
        });
      });
    };
    tryListen();
  });
}
