/**
 * Spawns the RPC daemon completely detached from the caller's process/job pipes
 * so shell tasks and lifecycle hooks exit immediately without hanging.
 */
export declare function spawnDaemonDetached(cliScriptPath: string): void;
