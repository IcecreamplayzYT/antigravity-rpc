import { ActivityState, ClientType, RpcState } from './types.js';
export interface HookPayload {
    tool_name?: string;
    toolName?: string;
    model?: string;
    cwd?: string;
    project_dir?: string;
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
export declare function mapToolToActivity(toolName?: string): {
    state: ActivityState;
    label: string;
};
export declare function mapHookEventToPatch(client: ClientType, event: string, payload: HookPayload): Partial<RpcState>;
export declare function isDaemonRunning(pidFile?: string): boolean;
export declare function ensureDaemonStarted(): void;
export declare function readStdinSafe(timeoutMs?: number): Promise<string>;
export declare function handleHookCommand(client: ClientType, event: string): Promise<void>;
