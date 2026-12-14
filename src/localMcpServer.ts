import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { buildArxProduction } from './buildModule';
import {
  checkArxProject,
  createArxProject,
  deleteArxProject,
  listArxProjects,
} from './projectCommands';
import {
  isVerifiedArxProjectDir,
  resolveSafeFileInProject,
  resolveSafeProjectDir,
  resolveSafeWorkspaceRoot,
} from './projectSecurity';
import type { ArxProjectTemplate } from './projectTemplates';
import { runArx } from './runtime';

interface JsonRpcReq {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

const LOCAL_MCP_TOOLS = [
  {
    name: 'arx_local_create_project',
    description: 'Create a native local ARX project folder (web, game, or video) inside the sandboxed workspace.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Safe project folder name (alphanumeric, -, _).' },
        template: { type: 'string', enum: ['web', 'game', 'video'], description: 'Starter template.' },
      },
      required: ['name'],
    },
  },
  {
    name: 'arx_local_list_projects',
    description: 'List all verified native ARX projects inside the sandboxed local workspace.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'arx_local_check_project',
    description: 'Validate a local ARX project with Zero-Trust diagnostics.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Project folder name inside workspace.' },
      },
      required: ['name'],
    },
  },
  {
    name: 'arx_local_run_file',
    description: 'Execute a pure ARX script file inside a verified local project and return console std() output.',
    inputSchema: {
      type: 'object',
      properties: {
        project: { type: 'string', description: 'Verified ARX project folder name.' },
        relativePath: { type: 'string', description: 'Relative .arx script path.' },
      },
      required: ['project', 'relativePath'],
    },
  },
  {
    name: 'arx_local_write_file',
    description: 'Write an .arx file inside a verified local ARX project and immediately verify syntax.',
    inputSchema: {
      type: 'object',
      properties: {
        project: { type: 'string', description: 'Verified ARX project folder name.' },
        relativePath: { type: 'string', description: 'Relative .arx path (e.g. app.arx, components/Nav.arx).' },
        content: { type: 'string', description: 'Full ARX file source code.' },
      },
      required: ['project', 'relativePath', 'content'],
    },
  },
  {
    name: 'arx_local_build_project',
    description: 'Build a minified production bundle (dist/index.html, app.min.js, styles.min.css) for a local ARX project.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Project folder name inside workspace.' },
        outDir: { type: 'string', description: 'Optional output directory name (default: dist).' },
      },
      required: ['name'],
    },
  },
  {
    name: 'arx_local_delete_project',
    description: 'Permanently delete a verified local ARX project (requires confirmName === name).',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Project folder name.' },
        confirmName: { type: 'string', description: 'Must match name exactly to confirm deletion.' },
      },
      required: ['name', 'confirmName'],
    },
  },
];

export function handleLocalMcpRequest(req: JsonRpcReq, workspaceDir: string): Record<string, unknown> | null {
  const id = req.id ?? null;
  const method = req.method ?? '';

  if (method === 'notifications/initialized') return null;

  if (method === 'initialize') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2024-11-05',
        serverInfo: { name: 'arx-local-mcp', version: '1.3.0' },
        capabilities: { tools: { listChanged: false } },
        instructions: `ARX Local Zero-Trust MCP active for workspace: ${workspaceDir}. All operations are strictly jailed to this workspace.`,
      },
    };
  }

  if (method === 'tools/list') {
    return { jsonrpc: '2.0', id, result: { tools: LOCAL_MCP_TOOLS } };
  }

  if (method === 'tools/call') {
    const params = req.params ?? {};
    const toolName = String(params.name ?? '');
    const args = (params.arguments ?? {}) as Record<string, unknown>;
    const ok = (payload: unknown) => ({
      jsonrpc: '2.0',
      id,
      result: { content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }] },
    });

    if (toolName === 'arx_local_create_project') {
      const tpl = args.template === 'game' || args.template === 'video' ? (args.template as ArxProjectTemplate) : 'web';
      return ok(createArxProject({ name: String(args.name ?? ''), template: tpl, workspaceDir }));
    }
    if (toolName === 'arx_local_list_projects') {
      return ok({ workspaceDir, projects: listArxProjects(workspaceDir) });
    }
    if (toolName === 'arx_local_check_project') {
      const dir = resolveSafeProjectDir(workspaceDir, String(args.name ?? ''));
      return ok(checkArxProject(dir));
    }
    if (toolName === 'arx_local_run_file') {
      try {
        const projectDir = resolveSafeProjectDir(workspaceDir, String(args.project ?? ''));
        if (!isVerifiedArxProjectDir(projectDir)) return ok({ ok: false, error: 'Target is not a verified ARX project.' });
        const filePath = resolveSafeFileInProject(projectDir, String(args.relativePath ?? 'app.arx'));
        const source = fs.readFileSync(filePath, 'utf8');
        return ok(runArx(source));
      } catch (err) {
        return ok({ ok: false, error: err instanceof Error ? err.message : String(err) });
      }
    }
    if (toolName === 'arx_local_write_file') {
      try {
        const projectDir = resolveSafeProjectDir(workspaceDir, String(args.project ?? ''));
        if (!isVerifiedArxProjectDir(projectDir)) {
          return ok({ ok: false, error: 'Target is not a verified ARX project.' });
        }
        const rel = String(args.relativePath ?? '');
        if (!rel.endsWith('.arx') && rel !== 'AGENTS.md') {
          return ok({ ok: false, error: 'Only .arx files and AGENTS.md can be written via arx_local_write_file.' });
        }
        const target = resolveSafeFileInProject(projectDir, rel);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, String(args.content ?? ''), 'utf8');
        const check = checkArxProject(target);
        return ok({ ok: check.ok, path: target, check });
      } catch (err) {
        return ok({ ok: false, error: err instanceof Error ? err.message : String(err) });
      }
    }
    if (toolName === 'arx_local_build_project') {
      const dir = resolveSafeProjectDir(workspaceDir, String(args.name ?? ''));
      return ok(buildArxProduction({ projectDir: dir, outDir: typeof args.outDir === 'string' ? args.outDir : 'dist' }));
    }
    if (toolName === 'arx_local_delete_project') {
      const name = String(args.name ?? '');
      const confirmName = String(args.confirmName ?? '');
      return ok(deleteArxProject({ name, workspaceDir, force: Boolean(name) && name === confirmName }));
    }
    return { jsonrpc: '2.0', id, error: { code: -32601, message: `Unknown tool: ${toolName}` } };
  }

  return { jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } };
}

export function startLocalArxMcpStdio(rawWorkspaceDir?: string): void {
  const workspaceDir = resolveSafeWorkspaceRoot(rawWorkspaceDir);
  const rl = readline.createInterface({ input: process.stdin, terminal: false });
  rl.on('line', (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    try {
      const req = JSON.parse(trimmed) as JsonRpcReq;
      const res = handleLocalMcpRequest(req, workspaceDir);
      if (res) process.stdout.write(`${JSON.stringify(res)}\n`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid JSON-RPC message';
      process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: msg } })}\n`);
    }
  });
}
