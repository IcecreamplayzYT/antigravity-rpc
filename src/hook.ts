import path from 'node:path';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ActivityState, ClientType, RpcState } from './types.js';
import { DAEMON_PID_FILE } from './paths.js';
import { loadConfig, updateState } from './state.js';

export interface HookPayload {
  tool_name?: string;
  toolName?: string;
  model?: string;
  cwd?: string;
  project_dir?: string;
  session_id?: string;
  prompt?: string;
}

const TOOL_STATE_MAP: Array<{ pattern: RegExp; state: ActivityState; verb: string }> = [
  { pattern: /write|edit|replace|create|patch|multi_edit/i, state: 'coding', verb: 'Editing' },
  { pattern: /run_command|run_shell|shell|bash|exec|terminal/i, state: 'terminal', verb: 'Running' },
  { pattern: /search|grep|find|read|view|list|inspect|fetch/i, state: 'searching', verb: 'Reading' },
  { pattern: /swarm/i, state: 'swarm', verb: 'Orchestrating swarm' },
  { pattern: /plan|ask_question|update_steps/i, state: 'planning', verb: 'Planning' },
];

export function mapToolToActivity(toolName?: string): { state: ActivityState; verb: string } {
  if (!toolName) return { state: 'thinking', verb: 'Working' };
  for (const entry of TOOL_STATE_MAP) {
    if (entry.pattern.test(toolName)) {
      return { state: entry.state, verb: entry.verb };
    }
  }
  return { state: 'coding', verb: 'Using' };
}

export function mapHookEventToPatch(
  client: ClientType,
  event: string,
  payload: HookPayload
): Partial<RpcState> {
  const cwd = payload.project_dir || payload.cwd || process.env.GEMINI_PROJECT_DIR || process.cwd();
  const project = path.basename(cwd) || 'workspace';
  const toolName = payload.tool_name || payload.toolName;
  const base: Partial<RpcState> = {
    client,
    project,
    ...(payload.model ? { model: payload.model } : {}),
  };

  switch (event) {
    case 'SessionStart':
      return {
        ...base,
        state: 'idle',
        task: 'Session started',
        sessionStart: Date.now(),
      };
    case 'PreInvocation':
    case 'BeforeAgent':
      return {
        ...base,
        state: 'thinking',
        task: 'Thinking...',
      };
    case 'PreToolUse':
    case 'BeforeTool': {
      const mapped = mapToolToActivity(toolName);
      return {
        ...base,
        state: mapped.state,
        tool: toolName,
        task: toolName ? `${mapped.verb} (${toolName})` : mapped.verb,
      };
    }
    case 'PostToolUse':
    case 'AfterTool':
      return {
        ...base,
        state: 'thinking',
        tool: toolName,
        task: 'Processing results...',
      };
    case 'PostInvocation':
    case 'AfterAgent':
      return {
        ...base,
        state: 'idle',
        task: 'Ready for next prompt',
      };
    case 'Stop':
    case 'SessionEnd':
      return {
        ...base,
        state: 'idle',
        task: 'Session idle',
      };
    default:
      return {
        ...base,
        state: 'thinking',
        task: `Active (${event})`,
      };
  }
}

export function isDaemonRunning(pidFile = DAEMON_PID_FILE): boolean {
  try {
    if (!fs.existsSync(pidFile)) return false;
    const pid = Number(fs.readFileSync(pidFile, 'utf8').trim());
    if (!Number.isFinite(pid) || pid <= 0) return false;
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export function ensureDaemonStarted(): void {
  const config = loadConfig();
  if (!config.autoStartDaemon || !config.clientId) return;
  if (isDaemonRunning()) return;

  const __filename = fileURLToPath(import.meta.url);
  const cliPath = path.join(path.dirname(__filename), 'cli.js');
  if (!fs.existsSync(cliPath)) return;

  const child = spawn(process.execPath, [cliPath, 'daemon'], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  child.unref();
}

export async function readStdinSafe(timeoutMs = 250): Promise<string> {
  if (process.stdin.isTTY) return '';
  return await new Promise<string>((resolve) => {
    let data = '';
    const timer = setTimeout(() => resolve(data), timeoutMs);
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => {
      data += chunk;
    });
    process.stdin.on('end', () => {
      clearTimeout(timer);
      resolve(data);
    });
    process.stdin.on('error', () => {
      clearTimeout(timer);
      resolve(data);
    });
  });
}

export async function handleHookCommand(client: ClientType, event: string): Promise<void> {
  const raw = await readStdinSafe();
  let payload: HookPayload = {};
  if (raw.trim()) {
    try {
      payload = JSON.parse(raw) as HookPayload;
    } catch {
      payload = {};
    }
  }

  const patch = mapHookEventToPatch(client, event, payload);
  updateState(patch);
  ensureDaemonStarted();

  // Gemini CLI requires strict JSON on stdout with exit 0; Antigravity expects empty stdout on allow.
  if (client === 'gemini-cli') {
    process.stdout.write('{}\n');
  }
}
