import fs from 'node:fs';
import path from 'node:path';
import { Client } from '@xhayper/discord-rpc';
import { DAEMON_LOG_FILE, DAEMON_PID_FILE, STATE_DIR, STATE_FILE } from './paths.js';
import { buildDiscordActivity, loadConfig, loadState, saveStats, updateState } from './state.js';
import { readLiveSessionFromFilesystem, scanAntigravityHistory } from './scanner.js';
import { syncLeaderboardStats } from './leaderboard.js';
function log(message) {
    const line = `[${new Date().toISOString()}] ${message}\n`;
    try {
        fs.mkdirSync(path.dirname(DAEMON_LOG_FILE), { recursive: true });
        fs.appendFileSync(DAEMON_LOG_FILE, line, 'utf8');
    }
    catch {
        // Ignore log write errors
    }
}
export async function runDaemon() {
    const config = loadConfig();
    if (!config.clientId) {
        console.error('Error: Discord clientId is not configured. Run `gemini-rpc setup` first.');
        process.exit(1);
    }
    fs.mkdirSync(STATE_DIR, { recursive: true });
    // Single-instance guard: if another daemon already holds a live PID, exit cleanly to avoid duplicate IPC sockets
    try {
        if (fs.existsSync(DAEMON_PID_FILE)) {
            const existingPid = Number(fs.readFileSync(DAEMON_PID_FILE, 'utf8').trim());
            if (Number.isFinite(existingPid) && existingPid > 0 && existingPid !== process.pid) {
                process.kill(existingPid, 0);
                process.exit(0);
            }
        }
    }
    catch {
        // Stale PID file; safe to claim
    }
    fs.writeFileSync(DAEMON_PID_FILE, String(process.pid), 'utf8');
    let client = null;
    let connected = false;
    let shuttingDown = false;
    let retryDelayMs = 2000;
    let lastPayloadJson = '';
    let lastLeaderboardSyncAt = 0;
    let lastFullScanAt = 0;
    let cachedTotalSeconds = 0;
    let cachedWeeklyTokens = 0;
    const cleanup = async () => {
        if (shuttingDown)
            return;
        shuttingDown = true;
        log('Daemon shutting down...');
        try {
            if (client && connected) {
                await client.user?.clearActivity();
                await client.destroy();
            }
        }
        catch {
            // ignore
        }
        try {
            if (fs.existsSync(DAEMON_PID_FILE)) {
                fs.unlinkSync(DAEMON_PID_FILE);
            }
        }
        catch {
            // ignore
        }
        process.exit(0);
    };
    process.on('SIGINT', () => void cleanup());
    process.on('SIGTERM', () => void cleanup());
    const syncAndPush = async (forceFullScan = false) => {
        if (!client || !connected)
            return;
        const now = Date.now();
        const currentConfig = loadConfig();
        // Full multi-file scan every 15s; ultra-fast (<2ms) tail check every 2s for instant model & swarm switches
        if (forceFullScan || now - lastFullScanAt >= 15_000) {
            lastFullScanAt = now;
            const scanned = scanAntigravityHistory(now);
            cachedTotalSeconds = scanned.totalActiveSeconds;
            cachedWeeklyTokens = scanned.weeklyTokens;
            saveStats({
                totalActiveSeconds: scanned.totalActiveSeconds,
                weeklyTokens: scanned.weeklyTokens,
                lastTickAt: now,
            });
        }
        const live = readLiveSessionFromFilesystem(now);
        let state = loadState(STATE_FILE);
        const patch = {};
        if (live?.model && (live.model !== state.model || (live.effort && live.effort !== state.effort))) {
            patch.model = live.model;
            if (live.effort)
                patch.effort = live.effort;
        }
        // If transcript shows a newer swarm/coding/prompt state than state.json, sync immediately
        if (live?.state && live.mtimeMs > state.updatedAt + 500) {
            patch.state = live.state;
            if (live.task)
                patch.task = live.task;
        }
        // If current workspace is bare 'scratch' or generic, upgrade to real scratch subfolder project
        if (live?.project && (!state.project || state.project.toLowerCase() === 'scratch' || state.project === 'workspace')) {
            patch.project = live.project;
        }
        if (Object.keys(patch).length > 0) {
            state = { ...state, ...patch };
            updateState(patch);
        }
        const cycleSlot = Math.floor(now / 15_000);
        const activity = buildDiscordActivity(state, currentConfig, now, cycleSlot, cachedTotalSeconds, cachedWeeklyTokens);
        if (now - lastLeaderboardSyncAt >= 120_000) {
            lastLeaderboardSyncAt = now;
            void syncLeaderboardStats(cachedWeeklyTokens, cachedTotalSeconds, state);
        }
        const payloadJson = JSON.stringify(activity);
        if (payloadJson === lastPayloadJson)
            return;
        lastPayloadJson = payloadJson;
        try {
            if (!activity) {
                await client.user?.clearActivity();
            }
            else {
                await client.user?.setActivity(activity);
            }
        }
        catch (err) {
            log(`Failed to update activity: ${err instanceof Error ? err.message : String(err)}`);
        }
    };
    const connectLoop = async () => {
        while (!shuttingDown) {
            try {
                client = new Client({ clientId: loadConfig().clientId });
                client.on('ready', () => {
                    connected = true;
                    retryDelayMs = 2000;
                    lastPayloadJson = '';
                    log('Connected to Discord RPC');
                    void syncAndPush();
                });
                client.on('disconnected', () => {
                    connected = false;
                    log('Disconnected from Discord RPC');
                });
                await client.login();
                await syncAndPush(true);
                // Fast 2s tick for instant model switches & swarm detection; full scan & subtitle rotation every 15s
                while (connected && !shuttingDown) {
                    await syncAndPush(false);
                    await new Promise((r) => setTimeout(r, 2_000));
                }
            }
            catch (err) {
                connected = false;
                log(`Discord RPC connection error: ${err instanceof Error ? err.message : String(err)}`);
            }
            if (!shuttingDown) {
                const jitter = Math.floor(Math.random() * 1000);
                await new Promise((r) => setTimeout(r, retryDelayMs + jitter));
                retryDelayMs = Math.min(retryDelayMs * 2, 60_000);
            }
        }
    };
    const watchDir = path.dirname(STATE_FILE);
    fs.mkdirSync(watchDir, { recursive: true });
    fs.watch(watchDir, (_eventType, filename) => {
        if (filename === path.basename(STATE_FILE)) {
            void syncAndPush();
        }
    });
    log(`Daemon started (PID ${process.pid})`);
    await connectLoop();
}
