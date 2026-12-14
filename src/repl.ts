import readline from 'node:readline';
import { runArx } from './runtime';

const STATEMENT_START_RE =
  /^(@state|@model|const|let|fn|class|model|enum|if|else|switch|for|while|do|try|throw|std|print)\b/;
const ASSIGN_RE = /^[a-zA-Z_][a-zA-Z0-9_.\[\]]*\s*(?:\+=|-=|\*=|\/=|%=|\+\+|--|=(?!=))/;

export function evalReplLine(
  line: string,
  history: string[],
): { ok: boolean; lines: string[]; committed: boolean; state: Record<string, unknown>; error?: string } {
  const trimmed = line.trim();
  if (!trimmed) return { ok: true, lines: [], committed: false, state: {} };

  const isStmt = STATEMENT_START_RE.test(trimmed) || ASSIGN_RE.test(trimmed);
  const prevRes = history.length > 0 ? runArx(history.join('\n')) : null;
  const prevOutCount = prevRes?.output.length ?? 0;

  const candidateLine = isStmt ? trimmed : `std(${trimmed})`;
  const candidateSrc = [...history, candidateLine].join('\n');
  const res = runArx(candidateSrc);

  if (!res.ok) {
    const errMsg = res.error ?? res.diagnostics[0]?.message ?? 'Runtime error';
    return { ok: false, lines: [], committed: false, state: res.state, error: errMsg };
  }

  const newOutput = res.output.slice(prevOutCount).map((e) => {
    const prefix = e.level === 'warn' ? '[warn] ' : e.level === 'error' ? '[error] ' : '';
    return `${prefix}${e.message}`;
  });

  // Persist declarations and mutations in history (skip pure std/print/expression probes)
  const shouldCommit =
    isStmt && !/^(std|print)\b/.test(trimmed);
  if (shouldCommit) {
    history.push(trimmed);
  }

  return { ok: true, lines: newOutput, committed: shouldCommit, state: res.state };
}

export function startArxRepl(banner?: string): void {
  if (banner) console.log(banner);
  console.log('ARX Interactive REPL v1.3.0 - Type ARX code directly. Commands: .state, .clear, .help, .exit\n');

  const history: string[] = [];
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    prompt: 'arx> ',
  });

  rl.prompt();

  rl.on('line', (raw) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      rl.prompt();
      return;
    }
    if (trimmed === '.exit' || trimmed === 'exit') {
      rl.close();
      return;
    }
    if (trimmed === '.clear') {
      history.length = 0;
      console.log('Session state cleared.');
      rl.prompt();
      return;
    }
    if (trimmed === '.help') {
      console.log('Commands: .state (show variables), .clear (reset session), .exit (quit)');
      console.log('Examples: @state x = 10 | x += 5 | x * 2 | Math.sqrt(25) | "hello".toUpperCase()');
      rl.prompt();
      return;
    }
    if (trimmed === '.state') {
      const snap = history.length > 0 ? runArx(history.join('\n')).state : {};
      console.log(snap);
      rl.prompt();
      return;
    }

    const res = evalReplLine(trimmed, history);
    if (!res.ok) {
      console.error(`Error: ${res.error}`);
    } else {
      for (const out of res.lines) console.log(out);
    }
    rl.prompt();
  });

  rl.on('close', () => {
    console.log('Goodbye!');
  });
}
