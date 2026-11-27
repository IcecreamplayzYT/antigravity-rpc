import fs from 'node:fs';
import path from 'node:path';
import {
  ActivityState,
  ClientType,
  DiscordActivityPayload,
  EffortLevel,
  RpcConfig,
  RpcState,
  RpcStats,
} from './types.js';
import { CONFIG_FILE, STATE_FILE, STATS_FILE } from './paths.js';

export const DEFAULT_CLIENT_ID = '1575934186941063168';
export const DEFAULT_ASSET_BASE_URL =
  'https://raw.githubusercontent.com/IcecreamplayzYT/antigravity-rpc/main/assets/sprites';
export const DEFAULT_REPO_URL = 'https://github.com/IcecreamplayzYT/antigravity-rpc';

export const DEFAULT_CONFIG: RpcConfig = {
  clientId: DEFAULT_CLIENT_ID,
  idleTimeoutMinutes: 10,
  clearTimeoutMinutes: 30,
  autoStartDaemon: true,
  assetBaseUrl: DEFAULT_ASSET_BASE_URL,
  buttonLabel: 'Install Antigravity RPC ->',
  buttonUrl: DEFAULT_REPO_URL,
};

export function createDefaultState(
  client: ClientType = 'antigravity',
  project = path.basename(process.cwd()) || 'workspace'
): RpcState {
  const now = Date.now();
  return {
    client,
    state: 'idle',
    task: 'Ready for next prompt',
    project,
    model: 'Gemini 4 Hydrogen',
    effort: 'High',
    sessionStart: now,
    updatedAt: now,
  };
}

/** Atomically writes JSON to disk using a temp file + rename to avoid partial reads. */
export function writeJsonAtomic(filePath: string, data: unknown): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2) + '\n', 'utf8');
  fs.renameSync(tmpPath, filePath);
}

export function readJsonSafe<T>(filePath: string): T | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function loadConfig(configPath = CONFIG_FILE): RpcConfig {
  const loaded = readJsonSafe<Partial<RpcConfig>>(configPath);
  return {
    ...DEFAULT_CONFIG,
    ...(loaded ?? {}),
    clientId: process.env.GEMINI_RPC_CLIENT_ID || loaded?.clientId || DEFAULT_CONFIG.clientId,
    assetBaseUrl:
      process.env.GEMINI_RPC_ASSET_BASE_URL || loaded?.assetBaseUrl || DEFAULT_CONFIG.assetBaseUrl,
  };
}

export function saveConfig(config: Partial<RpcConfig>, configPath = CONFIG_FILE): RpcConfig {
  const merged: RpcConfig = {
    ...loadConfig(configPath),
    ...config,
  };
  writeJsonAtomic(configPath, merged);
  return merged;
}

export function loadState(statePath = STATE_FILE): RpcState {
  return readJsonSafe<RpcState>(statePath) ?? createDefaultState();
}

export function updateState(patch: Partial<RpcState>, statePath = STATE_FILE): RpcState {
  const current = readJsonSafe<RpcState>(statePath);
  const now = Date.now();
  const next: RpcState = {
    ...(current ?? createDefaultState(patch.client, patch.project)),
    ...patch,
    sessionStart: current?.sessionStart ?? patch.sessionStart ?? now,
    updatedAt: now,
  };
  writeJsonAtomic(statePath, next);
  return next;
}

export function loadStats(statsPath = STATS_FILE): RpcStats {
  return (
    readJsonSafe<RpcStats>(statsPath) ?? {
      totalActiveSeconds: 0,
      lastTickAt: Date.now(),
    }
  );
}

export function recordActiveSeconds(seconds: number, statsPath = STATS_FILE): RpcStats {
  const current = loadStats(statsPath);
  const next: RpcStats = {
    totalActiveSeconds: current.totalActiveSeconds + Math.max(0, Math.round(seconds)),
    lastTickAt: Date.now(),
  };
  writeJsonAtomic(statsPath, next);
  return next;
}

const LARGE_IMAGE_KEYS: Record<ActivityState, string> = {
  idle: 'gemini_idle',
  coding: 'gemini_coding',
  thinking: 'gemini_thinking',
  terminal: 'gemini_terminal',
  searching: 'gemini_searching',
  planning: 'gemini_planning',
  swarm: 'gemini_swarm',
  sleeping: 'gemini_sleeping',
};

const STATE_LABELS: Record<ActivityState, string> = {
  idle: 'Chillin',
  coding: 'Cookin Code',
  thinking: 'Brainstorming',
  terminal: 'Terminal Wizardry',
  searching: 'Digging Around',
  planning: 'Scheming',
  swarm: 'Swarm Mode',
  sleeping: 'Catching Zzzs',
};

/** Strips effort suffixes like "(Medium)", "(High)", "Low", "Extrahigh" from model names. */
export function cleanModelName(model: string): string {
  return (
    model
      .replace(/\s*\((low|med|medium|high|extrahigh|extra high)\)\s*/gi, '')
      .replace(/\s+(low|med|medium|high|extrahigh|extra high)$/gi, '')
      .trim() || 'Gemini'
  );
}

export function normalizeEffort(raw?: string): EffortLevel {
  const val = (raw ?? '').toLowerCase().trim();
  if (val === 'low') return 'Low';
  if (val === 'high') return 'High';
  if (val === 'extrahigh' || val === 'extra-high' || val === 'extra high') return 'Extrahigh';
  return 'Med';
}

export function formatCumulativeTime(totalSeconds: number): string {
  const secs = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(secs / 3600);
  const mins = Math.floor((secs % 3600) / 60);
  if (hours > 0) {
    return `${hours}h ${mins}m total session time`;
  }
  if (mins > 0) {
    return `${mins}m total session time`;
  }
  return `${secs}s total session time`;
}

export function resolveSpriteKeys(
  state: ActivityState,
  model = 'Gemini',
  effort: EffortLevel = 'Med',
  assetBaseUrl = DEFAULT_ASSET_BASE_URL
) {
  const baseKey = LARGE_IMAGE_KEYS[state] ?? 'gemini_idle';
  const cleanModel = cleanModelName(model);
  const trimmedBase = assetBaseUrl.replace(/\/+$/, '');
  const largeImageKey = trimmedBase ? `${trimmedBase}/${baseKey}.gif` : `${baseKey}_f0`;

  return {
    largeImageKey,
    largeImageText: `${STATE_LABELS[state]} · ${cleanModel} · Effort: ${effort}`,
  };
}

function truncateDiscordField(value: string, maxLen = 128): string {
  if (value.length <= maxLen) return value;
  return `${value.slice(0, maxLen - 3)}...`;
}

export function computeEffectiveState(
  rpcState: RpcState,
  config: RpcConfig,
  now = Date.now()
): ActivityState | 'clear' {
  const elapsedMs = now - rpcState.updatedAt;
  const clearMs = config.clearTimeoutMinutes * 60_000;
  const idleMs = config.idleTimeoutMinutes * 60_000;

  if (config.clearTimeoutMinutes > 0 && elapsedMs >= clearMs) {
    return 'clear';
  }
  if (config.idleTimeoutMinutes > 0 && elapsedMs >= idleMs && rpcState.state !== 'sleeping') {
    return 'sleeping';
  }
  return rpcState.state;
}

/**
 * Builds the Discord Rich Presence activity payload:
 * - No bottom-right small badge
 * - Subtitle 1 (`details`) alternates every 15s (cycleSlot % 2) between current task/state and total session time
 * - Subtitle 2 (`state`) stays strictly as the clean model name alone
 * - Hover (`largeImageText`) shows State · Model · Effort
 */
export function buildDiscordActivity(
  rpcState: RpcState,
  config: RpcConfig,
  now = Date.now(),
  cycleSlot = 0,
  totalActiveSeconds = 0
): DiscordActivityPayload | null {
  const effectiveState = computeEffectiveState(rpcState, config, now);
  if (effectiveState === 'clear') {
    return null;
  }

  const cleanModel = cleanModelName(rpcState.model || 'Gemini');
  const effort = normalizeEffort(rpcState.effort);
  const sprites = resolveSpriteKeys(effectiveState, cleanModel, effort, config.assetBaseUrl);

  const elapsedThisSession = Math.max(0, Math.floor((now - rpcState.sessionStart) / 1000));
  const cumulativeSeconds = Math.max(totalActiveSeconds, elapsedThisSession);
  const totalTimeText = formatCumulativeTime(cumulativeSeconds);
  const statusText =
    effectiveState === 'sleeping'
      ? STATE_LABELS.sleeping
      : rpcState.task || STATE_LABELS[effectiveState];

  // Subtitle 1 rotates every 15s between active task/status and cumulative session time
  const details = cycleSlot % 2 === 0 ? statusText : totalTimeText;

  const payload: DiscordActivityPayload = {
    details: truncateDiscordField(details),
    state: truncateDiscordField(cleanModel),
    startTimestamp: Math.floor(rpcState.sessionStart / 1000),
    ...sprites,
    instance: false,
  };

  if (config.buttonLabel && config.buttonUrl) {
    payload.buttons = [
      {
        label: truncateDiscordField(config.buttonLabel, 32),
        url: config.buttonUrl,
      },
    ];
  }

  return payload;
}
