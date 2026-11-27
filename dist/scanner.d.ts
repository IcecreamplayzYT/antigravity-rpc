import { EffortLevel } from './types.js';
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
/** Reads just the tail of a single transcript.jsonl for fast hook model lookup. */
export declare function readLatestModelFromTranscript(transcriptPath?: string): {
    model?: string;
    effort?: EffortLevel;
};
