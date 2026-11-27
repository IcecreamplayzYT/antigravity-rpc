import { ActivityState, ClientType, DiscordActivityPayload, EffortLevel, RpcConfig, RpcState, RpcStats } from './types.js';
export declare const DEFAULT_CLIENT_ID = "1575934186941063168";
export declare const DEFAULT_ASSET_BASE_URL = "https://raw.githubusercontent.com/IcecreamplayzYT/antigravity-rpc/v1.3.0/assets/sprites";
export declare const DEFAULT_REPO_URL = "https://github.com/IcecreamplayzYT/antigravity-rpc";
export declare const DEFAULT_CONFIG: RpcConfig;
export declare function createDefaultState(client?: ClientType, project?: string): RpcState;
/** Atomically writes JSON to disk using a temp file + rename to avoid partial reads. */
export declare function writeJsonAtomic(filePath: string, data: unknown): void;
export declare function readJsonSafe<T>(filePath: string): T | null;
export declare function loadConfig(configPath?: string): RpcConfig;
export declare function saveConfig(config: Partial<RpcConfig>, configPath?: string): RpcConfig;
export declare function loadState(statePath?: string): RpcState;
export declare function updateState(patch: Partial<RpcState>, statePath?: string): RpcState;
export declare function loadStats(statsPath?: string): RpcStats;
export declare function saveStats(stats: RpcStats, statsPath?: string): void;
export declare const STATE_LABELS: Record<ActivityState, string>;
/** Strips effort suffixes like "(Medium)", "(High)", "Low", "Extrahigh" from model names. */
export declare function cleanModelName(model: string): string;
export declare function normalizeEffort(raw?: string): EffortLevel;
export declare function formatCumulativeTime(totalSeconds: number): string;
export declare function formatCompactTokens(tokens: number): string;
export declare function formatWeeklyUsage(weeklyTokens: number, weeklyTokenLimit?: number, overrideText?: string): string;
export declare function resolveSpriteKeys(state: ActivityState, model?: string, effort?: EffortLevel, assetBaseUrl?: string): {
    largeImageKey: string;
    largeImageText: string;
};
export declare function computeEffectiveState(rpcState: RpcState, config: RpcConfig, now?: number): ActivityState | 'clear';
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
export declare function buildDiscordActivity(rpcState: RpcState, config: RpcConfig, now?: number, cycleSlot?: number, totalActiveSeconds?: number, weeklyTokens?: number): DiscordActivityPayload | null;
