import { ActivityState, EffortLevel } from './types.js';
export interface ScannedMetrics {
    totalActiveSeconds: number;
    weeklyTokens: number;
    latestModel?: string;
    latestEffort?: EffortLevel;
    latestStepMs: number;
}
/**
 * Converts slug model IDs like "gemini-4-carbon-medium" or "gemini-2.5-pro-high"
 * or UI strings like "Gemini 4 Carbon (Medium)" into { model, effort }.
 */
export declare function parseModelIdentifier(raw?: string): {
    model?: string;
    effort?: EffortLevel;
};
export declare function scanAntigravityHistory(now?: number): ScannedMetrics;
export interface LiveTranscriptSnapshot {
    model?: string;
    effort?: EffortLevel;
    state?: ActivityState;
    task?: string;
    project?: string;
    mtimeMs: number;
}
/**
 * Extracts a real project folder name when working inside `~/.gemini/antigravity/scratch/<project>/...`.
 */
export declare function extractScratchSubproject(text?: string): string | undefined;
export declare function classifyPromptText(text?: string): {
    state: ActivityState;
    task: string;
} | null;
/**
 * Fast (<2ms) local filesystem reader: inspects only the single most recently
 * modified Antigravity transcript tail to detect model switches, swarms, and
 * prompt-driven state changes without waiting for full history rescans.
 */
export declare function readLiveSessionFromFilesystem(now?: number): LiveTranscriptSnapshot | null;
/** Reads just the tail of a single transcript.jsonl for fast hook model lookup. */
export declare function readLatestModelFromTranscript(transcriptPath?: string): {
    model?: string;
    effort?: EffortLevel;
};
