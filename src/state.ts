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
  'https://raw.githubusercontent.com/IcecreamplayzYT/antigravity-rpc/v1.3.0/assets/sprites';
export const DEFAULT_REPO_URL = 'https://icecreamplayzyt.github.io/antigravity-rpc/';

export const DEFAULT_CONFIG: RpcConfig = {
  clientId: DEFAULT_CLIENT_ID,
  idleTimeoutMinutes: 10,
  clearTimeoutMinutes: 30,
  autoStartDaemon: true,
  autoUpdate: true,
  showProject: true,
  assetBaseUrl: DEFAULT_ASSET_BASE_URL,
  buttonLabel: 'Install antigrav-rpc',
  buttonUrl: DEFAULT_REPO_URL,
  weeklyTokenLimit: 0, // Optional token cap to show %; when 0, formats compact token count
};

export function createDefaultState(
  client: ClientType = 'antigravity',
  project = path.basename(process.cwd()) || 'workspace'
): RpcState {
  const now = Date.now();
  return {
    client,
    state: 'idle',
    task: 'Chillin',
    project,
    model: 'Gemini 4 Carbon',
    effort: 'Med',
    sessionStart: now,
    updatedAt: now,
  };
}

/** Atomically writes JSON to disk using a temp file + rename to avoid partial reads. */
export function writeJsonAtomic(filePath: string, data: unknown): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const content = JSON.stringify(data, null, 2) + '\n';
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 7)}.tmp`;
  try {
    fs.writeFileSync(tmpPath, content, 'utf8');
    fs.renameSync(tmpPath, filePath);
  } catch {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore
    }
    try {
      fs.writeFileSync(filePath, content, 'utf8');
    } catch {
      // ignore transient concurrent write lock on Windows
    }
  }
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
      weeklyTokens: 0,
      lastTickAt: Date.now(),
    }
  );
}

export function saveStats(stats: RpcStats, statsPath = STATS_FILE): void {
  writeJsonAtomic(statsPath, stats);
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

export const STATE_LABELS: Record<ActivityState, string> = {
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
      .replace(/\s*\((low|med|medium|high|extrahigh|extra[- ]high)\)\s*/gi, '')
      .replace(/\s+(low|med|medium|high|extrahigh|extra[- ]high)$/gi, '')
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

export function formatCompactTokens(tokens: number): string {
  if (tokens >= 1_000_000_000) {
    return `${(tokens / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}B`;
  }
  if (tokens >= 1_000_000) {
    return `${(tokens / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (tokens >= 1_000) {
    return `${(tokens / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  }
  return String(Math.max(0, Math.floor(tokens)));
}

export function formatWeeklyUsage(
  weeklyTokens: number,
  weeklyTokenLimit = 0,
  overrideText?: string
): string {
  if (overrideText && overrideText.trim()) {
    const t = overrideText.trim();
    return /week/i.test(t) ? t : `${t} this week`;
  }
  if (weeklyTokenLimit > 0) {
    const pct = Math.min(100, Math.round((weeklyTokens / weeklyTokenLimit) * 100));
    return `${pct}% weekly limit used`;
  }
  return `${formatCompactTokens(weeklyTokens)} tokens this week`;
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

/** Sanitizes task strings so repo folder names like Gemini-Rich Precense never leak onto the card. */
function cleanStatusText(rawTask: string | undefined, state: ActivityState): string {
  if (!rawTask || !rawTask.trim()) return STATE_LABELS[state];
  const cleaned = rawTask.replace(/Gemini[- ]Rich Precense/gi, '').trim();
  return cleaned || STATE_LABELS[state];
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
 * - No bottom-right circular badge
 * - Subtitle 1 (`details`) rotates every 15s across 3 slots:
 *     0: Active task / casual status
 *     1: Cumulative session time across all chats
 *     2: Weekly usage
 * - Subtitle 2 (`state`) stays strictly as the clean model name alone
 * - Hover (`largeImageText`) shows State · Model · Effort
 */
export function buildDiscordActivity(
  rpcState: RpcState,
  config: RpcConfig,
  now = Date.now(),
  cycleSlot = 0,
  totalActiveSeconds = 0,
  weeklyTokens = 0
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

  const statusText =
    effectiveState === 'sleeping'
      ? STATE_LABELS.sleeping
      : cleanStatusText(rpcState.task, effectiveState);
  const totalTimeText = formatCumulativeTime(cumulativeSeconds);
  const weeklyText = formatWeeklyUsage(weeklyTokens, config.weeklyTokenLimit, rpcState.weeklyUsage);

  const rotation = [statusText];
  const hiddenProjects = new Set(['workspace', 'scratch', 'tmp', 'temp', '.gemini']);
  if (
    config.showProject &&
    rpcState.project &&
    !hiddenProjects.has(rpcState.project.toLowerCase())
  ) {
    rotation.push(`Working on ${rpcState.project}`);
  }
  rotation.push(totalTimeText, weeklyText);
  const details = rotation[Math.abs(cycleSlot) % rotation.length];

  const payload: DiscordActivityPayload = {
    name: rpcState.client === 'gemini-cli' ? 'Gemini CLI' : 'Antigravity',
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
