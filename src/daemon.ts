import fs from 'node:fs';
import path from 'node:path';
import { Client } from '@xhayper/discord-rpc';
import { DAEMON_LOG_FILE, DAEMON_PID_FILE, STATE_DIR, STATE_FILE } from './paths.js';
import { buildDiscordActivity, loadConfig, loadState, loadStats, recordActiveSeconds } from './state.js';

function log(message: string): void {
  const line = `[${new Date().toISOString()}] ${message}\n`;
  try {
    fs.mkdirSync(path.dirname(DAEMON_LOG_FILE), { recursive: true });
    fs.appendFileSync(DAEMON_LOG_FILE, line, 'utf8');
  } catch {
    // Ignore log write errors
  }
}

export async function runDaemon(): Promise<void> {
  const config = loadConfig();
  if (!config.clientId) {
    console.error('Error: Discord clientId is not configured. Run `gemini-rpc setup` first.');
    process.exit(1);
  }

  fs.mkdirSync(STATE_DIR, { recursive: true });
  fs.writeFileSync(DAEMON_PID_FILE, String(process.pid), 'utf8');

  let client: Client | null = null;
  let connected = false;
  let shuttingDown = false;
  let retryDelayMs = 2000;
  let lastPayloadJson = '';

  const cleanup = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    log('Daemon shutting down...');
    try {
      if (client && connected) {
        await client.user?.clearActivity();
        await client.destroy();
      }
    } catch {
      // ignore
    }
    try {
      if (fs.existsSync(DAEMON_PID_FILE)) {
        fs.unlinkSync(DAEMON_PID_FILE);
      }
    } catch {
      // ignore
    }
    process.exit(0);
  };

  process.on('SIGINT', () => void cleanup());
  process.on('SIGTERM', () => void cleanup());

  const pushActivity = async () => {
    if (!client || !connected) return;
    const now = Date.now();
    const currentConfig = loadConfig();
    const state = loadState(STATE_FILE);
    const stats = loadStats();
    // Subtitle 1 rotates every 15 seconds (15,000 ms)
    const cycleSlot = Math.floor(now / 15_000);
    const activity = buildDiscordActivity(state, currentConfig, now, cycleSlot, stats.totalActiveSeconds);

    const payloadJson = JSON.stringify(activity);
    if (payloadJson === lastPayloadJson) return;
    lastPayloadJson = payloadJson;

    try {
      if (!activity) {
        await client.user?.clearActivity();
      } else {
        await client.user?.setActivity(activity);
      }
    } catch (err) {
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
          void pushActivity();
        });
        client.on('disconnected', () => {
          connected = false;
          log('Disconnected from Discord RPC');
        });

        await client.login();
        // Tick every 15s: record cumulative session time and rotate subtitle 1
        while (connected && !shuttingDown) {
          recordActiveSeconds(15);
          await pushActivity();
          await new Promise((r) => setTimeout(r, 15_000));
        }
      } catch (err) {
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

  // Watch state file for instant updates when state/task/model changes
  const watchDir = path.dirname(STATE_FILE);
  fs.mkdirSync(watchDir, { recursive: true });
  fs.watch(watchDir, (_eventType, filename) => {
    if (filename === path.basename(STATE_FILE)) {
      void pushActivity();
    }
  });

  log(`Daemon started (PID ${process.pid})`);
  await connectLoop();
}
