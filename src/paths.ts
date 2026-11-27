import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const PACKAGE_ROOT = path.resolve(__dirname, '..');
export const STATE_DIR = path.join(os.tmpdir(), 'gemini-rpc');
export const STATE_FILE = path.join(STATE_DIR, 'state.json');
export const DAEMON_PID_FILE = path.join(STATE_DIR, 'daemon.pid');
export const DAEMON_LOG_FILE = path.join(STATE_DIR, 'daemon.log');

export const CONFIG_DIR = path.join(os.homedir(), '.gemini-rpc');
export const CONFIG_FILE = path.join(CONFIG_DIR, 'config.json');
export const STATS_FILE = path.join(CONFIG_DIR, 'stats.json');

export const GEMINI_DIR = path.join(os.homedir(), '.gemini');
export const GEMINI_CLI_SETTINGS_FILE = path.join(GEMINI_DIR, 'settings.json');
export const GEMINI_CLI_SKILLS_DIR = path.join(GEMINI_DIR, 'skills', 'gemini-rpc');

export const ANTIGRAVITY_CONFIG_DIR = path.join(GEMINI_DIR, 'config');
export const ANTIGRAVITY_HOOKS_FILE = path.join(ANTIGRAVITY_CONFIG_DIR, 'hooks.json');
export const ANTIGRAVITY_SKILLS_DIR = path.join(ANTIGRAVITY_CONFIG_DIR, 'skills', 'gemini-rpc');

export const SPRITES_DIR = path.join(PACKAGE_ROOT, 'assets', 'sprites');
export const REPO_SKILL_DIR = path.join(PACKAGE_ROOT, '.agents', 'skills', 'gemini-rpc');
