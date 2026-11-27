import path from 'node:path';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ActivityState, ClientType, RpcState } from './types.js';
import { DAEMON_PID_FILE } from './paths.js';
import { loadConfig, updateState } from './state.js';
import { parseModelIdentifier, readLatestModelFromTranscript } from './scanner.js';

export interface HookPayload {
  // Gemini CLI & generic fields
  tool_name?: string;
  toolName?: string;
  model?: string;
  cwd?: string;
  project_dir?: string;
  // Antigravity camelCase fields (see hooks.md)
  modelName?: string;
  transcriptPath?: string;
  workspacePaths?: string[];
  toolCall?: {
    id?: string;
    name?: string;
    args?: Record<string, unknown>;
  };
}

const TOOL_STATE_MAP: Array<{ pattern: RegExp; state: ActivityState; label: string }> = [
  { pattern: /write|edit|replace|create|patch|multi_edit/i, state: 'coding', label: 'Cookin Code' },
  { pattern: /run_command|run_shell|shell|bash|exec|terminal/i, state: 'terminal', label: 'Terminal Wizardry' },
  { pattern: /search|grep|find|read|view|list|inspect|fetch/i, state: 'searching', label: 'Digging Around' },
  { pattern: /swarm/i, state: 'swarm', label: 'Swarm Mode' },
  { pattern: /plan|ask_question|update_steps/i, state: 'planning', label: 'Scheming' },
];

export function mapToolToActivity(toolName?: string): { state: ActivityState; label: string } {
  if (!toolName) return { state: 'thinking', label: 'Brainstorming' };
  for (const entry of TOOL_STATE_MAP) {
    if (entry.pattern.test(toolName)) {
      return { state: entry.state, label: entry.label };
    }
  }
  return { state: 'coding', label: 'Cookin Code' };
}

export function mapHookEventToPatch(
  client: ClientType,
  event: string,
  payload: HookPayload
): Partial<RpcState> {
  const cwd =
    payload.project_dir ||
    payload.cwd ||
    payload.workspacePaths?.[0] ||
    process.env.GEMINI_PROJECT_DIR ||
    process.cwd();
  const project = path.basename(cwd) || 'workspace';
  const toolName = payload.toolCall?.name || payload.tool_name || payload.toolName;

  // Resolve live model & effort from hook payload or transcript.jsonl tail
  const fromPayload = parseModelIdentifier(payload.modelName || payload.model);
  const fromTranscript = readLatestModelFromTranscript(payload.transcriptPath);
  const resolvedModel = fromTranscript.model || fromPayload.model;
  const resolvedEffort = fromTranscript.effort || fromPayload.effort;

  const base: Partial<RpcState> = {
    client,
    project,
    ...(resolvedModel ? { model: resolvedModel } : {}),
    ...(resolvedEffort ? { effort: resolvedEffort } : {}),
  };

  switch (event) {
    case 'SessionStart':
      return {
        ...base,
        state: 'idle',
        task: 'Chillin',
        sessionStart: Date.now(),
      };
    case 'PreInvocation':
    case 'BeforeAgent':
      return {
        ...base,
        state: 'thinking',
        task: 'Brainstorming',
      };
    case 'PreToolUse':
    case 'BeforeTool': {
      const mapped = mapToolToActivity(toolName);
      return {
        ...base,
        state: mapped.state,
        tool: toolName,
        task: mapped.label,
      };
    }
    case 'PostToolUse':
    case 'AfterTool':
      return {
        ...base,
        state: 'thinking',
        tool: toolName,
        task: 'Brainstorming',
      };
    case 'PostInvocation':
    case 'AfterAgent':
    case 'Stop':
    case 'SessionEnd':
      return {
        ...base,
        state: 'idle',
        task: 'Chillin',
      };
    default:
      return {
        ...base,
        state: 'thinking',
        task: 'Brainstorming',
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

  // Antigravity PreToolUse requires {"decision":"allow"}; all other events accept {}.
  if (client === 'antigravity' && event === 'PreToolUse') {
    process.stdout.write('{"decision":"allow"}\n');
  } else {
    process.stdout.write('{}\n');
  }
}
