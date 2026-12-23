export type ClientType = 'gemini-cli' | 'antigravity';

export type ActivityState =
  | 'idle'
  | 'coding'
  | 'thinking'
  | 'terminal'
  | 'searching'
  | 'planning'
  | 'swarm'
  | 'sleeping';

export type EffortLevel = 'Low' | 'Med' | 'High' | 'Extrahigh';

export const ACTIVITY_STATES: readonly ActivityState[] = [
  'idle',
  'coding',
  'thinking',
  'terminal',
  'searching',
  'planning',
  'swarm',
  'sleeping',
] as const;

export interface RpcState {
  client: ClientType;
  state: ActivityState;
  task: string;
  project: string;
  model: string;
  effort?: EffortLevel;
  weeklyUsage?: string;
  tool?: string;
  sessionStart: number;
  updatedAt: number;
  pid?: number;
}

export interface RpcStats {
  totalActiveSeconds: number;
  weeklyTokens: number;
  lastTickAt: number;
}

export interface LeaderboardProfile {
  discordId: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  syncToken: string;
  joinedAt: number;
}

export interface RpcConfig {
  clientId: string;
  idleTimeoutMinutes: number;
  clearTimeoutMinutes: number;
  autoStartDaemon: boolean;
  autoUpdate: boolean;
  showProject: boolean;
  assetBaseUrl: string;
  buttonLabel: string;
  buttonUrl: string;
  weeklyTokenLimit: number;
  leaderboard?: LeaderboardProfile;
}

export interface DiscordActivityButton {
  label: string;
  url: string;
}

export interface DiscordActivityPayload {
  name: string;
  details: string;
  state: string;
  startTimestamp: number;
  largeImageKey: string;
  largeImageText: string;
  buttons?: DiscordActivityButton[];
  instance: false;
}
