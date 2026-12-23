import fs from 'node:fs';
import path from 'node:path';
import { Client } from '@xhayper/discord-rpc';
import { DAEMON_LOG_FILE, DAEMON_PID_FILE, STATE_DIR, STATE_FILE } from './paths.js';
import { buildDiscordActivity, loadConfig, loadState, saveStats, updateState } from './state.js';
import { scanAntigravityHistory } from './scanner.js';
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
    const syncAndPush = async () => {
        if (!client || !connected)
            return;
        const now = Date.now();
        const currentConfig = loadConfig();
        const scanned = scanAntigravityHistory(now);
        saveStats({
            totalActiveSeconds: scanned.totalActiveSeconds,
            weeklyTokens: scanned.weeklyTokens,
            lastTickAt: now,
        });
        let state = loadState(STATE_FILE);
        // Sync live model & effort from latest transcript whenever user switches models
        if (scanned.latestModel &&
            (scanned.latestModel !== state.model ||
                (scanned.latestEffort && scanned.latestEffort !== state.effort))) {
            state = {
                ...state,
                model: scanned.latestModel,
                ...(scanned.latestEffort ? { effort: scanned.latestEffort } : {}),
            };
            // Persist model without resetting updatedAt idle timer
            updateState({
                model: state.model,
                effort: state.effort,
            });
        }
        const cycleSlot = Math.floor(now / 15_000);
        const activity = buildDiscordActivity(state, currentConfig, now, cycleSlot, scanned.totalActiveSeconds, scanned.weeklyTokens);
        if (now - lastLeaderboardSyncAt >= 120_000) {
            lastLeaderboardSyncAt = now;
            void syncLeaderboardStats(scanned.weeklyTokens, scanned.totalActiveSeconds, state);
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
                // Tick every 15s to rotate Subtitle 1 across Task -> Total Session Time -> Weekly Usage
                while (connected && !shuttingDown) {
                    await syncAndPush();
                    await new Promise((r) => setTimeout(r, 15_000));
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
