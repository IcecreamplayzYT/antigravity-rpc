import { LeaderboardProfile, RpcState } from './types.js';
export declare const OAUTH_PORT = 48291;
export declare const OAUTH_REDIRECT_URI = "http://127.0.0.1:48291/callback";
export declare const LEADERBOARD_API_URL = "https://epophbfakokezttltugg.supabase.co/functions/v1/leaderboard-sync";
export interface LoginResult {
    ok: boolean;
    profile?: LeaderboardProfile;
    error?: string;
}
export declare function loginToLeaderboard(opts?: {
    openBrowser?: boolean;
    timeoutMs?: number;
}): Promise<LoginResult>;
export declare function syncLeaderboardStats(weeklyTokens: number, totalSeconds: number, state: RpcState): Promise<boolean>;
export declare function logoutFromLeaderboard(): Promise<{
    ok: boolean;
    message: string;
}>;
