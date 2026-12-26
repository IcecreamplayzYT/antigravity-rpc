import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ActivityState, ClientType, RpcState } from './types.js';
import { DAEMON_PID_FILE } from './paths.js';
import { loadConfig, updateState } from './state.js';
import { classifyPromptText, extractScratchSubproject, parseModelIdentifier, readLatestModelFromTranscript } from './scanner.js';
import { spawnDaemonDetached } from './spawn.js';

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
  prompt?: string;
  userMessage?: string;
  message?: string;
  toolCall?: {
    id?: string;
    name?: string;
    args?: Record<string, unknown>;
  };
}

const TOOL_STATE_MAP: Array<{ pattern: RegExp; state: ActivityState; label: string }> = [
  { pattern: /swarm|invoke_subagent|define_subagent|manage_subagents|send_message/i, state: 'swarm', label: 'Swarm Mode' },
  { pattern: /write|edit|replace|create|patch|multi_edit/i, state: 'coding', label: 'Cookin Code' },
  { pattern: /run_command|run_shell|shell|bash|exec|terminal/i, state: 'terminal', label: 'Terminal Wizardry' },
  { pattern: /search|grep|find|read|view|list|inspect|fetch/i, state: 'searching', label: 'Digging Around' },
  { pattern: /plan|ask_question|update_steps|task_boundary/i, state: 'planning', label: 'Scheming' },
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
  let project = path.basename(cwd) || 'workspace';
  if (project.toLowerCase() === 'scratch') {
    const argsStr = payload.toolCall?.args ? JSON.stringify(payload.toolCall.args) : '';
    const sub =
      extractScratchSubproject(cwd) ||
      extractScratchSubproject(argsStr) ||
      extractScratchSubproject(payload.prompt || payload.userMessage || payload.message);
    if (sub) {
      project = sub;
    }
  }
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
    case 'UserPromptSubmit': {
      const promptText = payload.prompt || payload.userMessage || payload.message;
      const fromPrompt = classifyPromptText(promptText);
      return {
        ...base,
        state: fromPrompt?.state ?? 'thinking',
        task: fromPrompt?.task ?? 'Brainstorming',
      };
    }
    case 'PreToolUse':
    case 'BeforeTool':
    case 'PostToolUse':
    case 'AfterTool': {
      const mapped = mapToolToActivity(toolName);
      return {
        ...base,
        state: mapped.state,
        tool: toolName,
        task: mapped.label,
      };
    }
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
  const ext = path.extname(__filename);
  const cliPath =
    path.basename(__filename).startsWith('antigravity-rpc')
      ? __filename
      : path.join(path.dirname(__filename), `cli${ext}`);
  spawnDaemonDetached(cliPath);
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
  // Only spawn daemon on Gemini CLI where hooks aren't managed by AntigravityRPC.exe,
  // and never block Antigravity's PreToolUse pipe.
  if (client === 'gemini-cli' && event === 'SessionStart') {
    ensureDaemonStarted();
  }

  // Antigravity PreToolUse requires {"decision":"allow"}; all other events accept {}.
  if (client === 'antigravity' && event === 'PreToolUse') {
    process.stdout.write('{"decision":"allow"}\n');
  } else {
    process.stdout.write('{}\n');
  }
}
