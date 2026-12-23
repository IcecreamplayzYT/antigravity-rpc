#!/usr/bin/env node
import { Command } from 'commander';
import pc from 'picocolors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnDaemonDetached } from './spawn.js';
import { ACTIVITY_STATES, ActivityState, ClientType } from './types.js';
import {
  ANTIGRAVITY_HOOKS_FILE,
  CONFIG_FILE,
  DAEMON_LOG_FILE,
  DAEMON_PID_FILE,
  GEMINI_CLI_SETTINGS_FILE,
  STATE_FILE,
} from './paths.js';
import {
  buildDiscordActivity,
  DEFAULT_ASSET_BASE_URL,
  DEFAULT_CLIENT_ID,
  loadConfig,
  loadState,
  normalizeEffort,
  saveConfig,
  saveStats,
  updateState,
} from './state.js';
import { ensureDaemonStarted, handleHookCommand, isDaemonRunning } from './hook.js';
import { runDaemon } from './daemon.js';
import { installSkillFiles, mergeAntigravityHooks, mergeGeminiCliHooks } from './setup.js';
import { scanAntigravityHistory } from './scanner.js';
import { loginToLeaderboard, logoutFromLeaderboard } from './leaderboard.js';
import { CURRENT_VERSION, runCliUpgrade } from './updater.js';

const program = new Command();

program
  .name('antigrav-rpc')
  .description('One-command Discord Rich Presence for Antigravity and Gemini CLI')
  .version(CURRENT_VERSION);

program
  .command('setup', { isDefault: true })
  .description('One-click setup: save defaults, install hooks & skill, and start the background RPC')
  .option('--client-id <id>', 'Discord Application Client ID')
  .option('--asset-base-url <url>', 'HTTPS base URL for animated GIFs')
  .option('--weekly-limit <tokens>', 'Optional weekly token limit to show percentage')
  .option('--show-project', 'Show current project name on Discord card')
  .option('--no-show-project', 'Hide current project name on Discord card')
  .option('--no-hooks', 'Skip installing hooks')
  .option('--no-skill', 'Skip installing the Agent Skill')
  .option('--no-start', 'Skip starting the background daemon')
  .action(
    (opts: {
      clientId?: string;
      assetBaseUrl?: string;
      weeklyLimit?: string;
      showProject?: boolean;
      hooks: boolean;
      skill: boolean;
      start: boolean;
    }) => {
      const current = loadConfig();
      const saved = saveConfig({
        clientId: opts.clientId || current.clientId || DEFAULT_CLIENT_ID,
        assetBaseUrl: opts.assetBaseUrl || DEFAULT_ASSET_BASE_URL,
        buttonLabel: 'Install antigrav-rpc',
        buttonUrl: 'https://icecreamplayzyt.github.io/antigravity-rpc/',
        ...(typeof opts.showProject === 'boolean' ? { showProject: opts.showProject } : {}),
        ...(opts.weeklyLimit ? { weeklyTokenLimit: Number(opts.weeklyLimit) || 0 } : {}),
      });
      console.log(pc.green(`✔ Saved config to ${CONFIG_FILE}`));

      if (opts.hooks) {
        mergeGeminiCliHooks();
        console.log(pc.green(`✔ Merged Gemini CLI hooks into ${GEMINI_CLI_SETTINGS_FILE}`));
        mergeAntigravityHooks();
        console.log(pc.green(`✔ Merged Antigravity hooks into ${ANTIGRAVITY_HOOKS_FILE}`));
      }

      if (opts.skill) {
        const installed = installSkillFiles();
        for (const p of installed) {
          console.log(pc.green(`✔ Installed Agent Skill to ${p}`));
        }
      }

      if (opts.start && !isDaemonRunning()) {
        const __filename = fileURLToPath(import.meta.url);
        const cliPath = path.basename(__filename).startsWith('antigravity-rpc')
          ? __filename
          : path.join(path.dirname(__filename), 'cli.js');
        spawnDaemonDetached(cliPath);
        console.log(pc.green('✔ Started antigrav-rpc background daemon'));
      }

      console.log(`  Client ID: ${pc.cyan(saved.clientId)}`);
      console.log(`  Sprites:   ${pc.cyan(saved.assetBaseUrl)}`);
    }
  );

program
  .command('start')
  .description('Start the background Discord RPC daemon')
  .action(() => {
    const config = loadConfig();
    if (!config.clientId) {
      console.error(pc.red('Error: No Discord Client ID configured. Run `gemini-rpc setup` first.'));
      process.exit(1);
    }
    if (isDaemonRunning()) {
      console.log(pc.yellow('antigravity-rpc daemon is already running.'));
      return;
    }
    const __filename = fileURLToPath(import.meta.url);
    const cliPath =
      path.basename(__filename).startsWith('antigravity-rpc')
        ? __filename
        : path.join(path.dirname(__filename), 'cli.js');
    spawnDaemonDetached(cliPath);
    console.log(pc.green('✔ Started antigravity-rpc background daemon'));
  });

program
  .command('stop')
  .description('Stop the background Discord RPC daemon')
  .action(() => {
    if (!fs.existsSync(DAEMON_PID_FILE)) {
      console.log(pc.yellow('antigravity-rpc daemon is not running.'));
      return;
    }
    const pid = Number(fs.readFileSync(DAEMON_PID_FILE, 'utf8').trim());
    try {
      process.kill(pid, 'SIGTERM');
      console.log(pc.green(`✔ Stopped antigravity-rpc daemon (PID ${pid})`));
    } catch {
      fs.unlinkSync(DAEMON_PID_FILE);
      console.log(pc.yellow('Cleaned up stale PID file.'));
    }
  });

program
  .command('config')
  .description('View or update antigrav-rpc settings (e.g. --show-project / --no-show-project)')
  .option('--show-project', 'Show current project name on Discord')
  .option('--no-show-project', 'Hide current project name on Discord')
  .action((opts: { showProject?: boolean }) => {
    if (typeof opts.showProject === 'boolean') {
      const saved = saveConfig({ showProject: opts.showProject });
      console.log(pc.green(`✔ showProject set to ${saved.showProject}`));
    } else {
      console.log(loadConfig());
    }
  });

program
  .command('status')
  .description('Show daemon status, live scanned history, and formatted Discord activity')
  .action(() => {
    const running = isDaemonRunning();
    const config = loadConfig();
    const scanned = scanAntigravityHistory();
    saveStats({
      totalActiveSeconds: scanned.totalActiveSeconds,
      weeklyTokens: scanned.weeklyTokens,
      lastTickAt: Date.now(),
    });

    const state = loadState();
    if (scanned.latestModel) {
      state.model = scanned.latestModel;
      if (scanned.latestEffort) state.effort = scanned.latestEffort;
    }

    const cycleSlot = Math.floor(Date.now() / 15_000);
    const activity = buildDiscordActivity(
      state,
      config,
      Date.now(),
      cycleSlot,
      scanned.totalActiveSeconds,
      scanned.weeklyTokens
    );

    console.log(pc.bold('antigravity-rpc status'));
    console.log(`  Daemon:       ${running ? pc.green('running') : pc.red('stopped')}`);
    console.log(`  Client ID:    ${pc.cyan(config.clientId)}`);
    console.log(`  Sprites URL:  ${pc.cyan(config.assetBaseUrl)}`);
    console.log(`  Total Time:   ${Math.round(scanned.totalActiveSeconds / 60)}m across all chats`);
    console.log(`  Weekly Usage: ${scanned.weeklyTokens.toLocaleString()} tokens (7d)`);
    console.log(
      `  Leaderboard:  ${
        config.leaderboard
          ? pc.green(`@${config.leaderboard.username}`)
          : pc.yellow('not joined (run `antigrav-rpc login`)')
      }`
    );
    console.log(`  State File:   ${STATE_FILE}`);
    console.log(`  Daemon Log:   ${DAEMON_LOG_FILE}`);
    console.log('');
    console.log(pc.bold('Current State:'), state);
    console.log(pc.bold('Discord Activity:'), activity);
  });

program
  .command('update')
  .description('Update the current Discord Rich Presence status')
  .option('--client <client>', 'Client: antigravity or gemini-cli', 'antigravity')
  .option('--state <state>', `Activity state: ${ACTIVITY_STATES.join(', ')}`, 'coding')
  .option('--task <task>', 'Short description of current task')
  .option('--model <model>', 'Active Gemini model name')
  .option('--effort <effort>', 'Effort level: Low, Med, High, Extrahigh')
  .option('--weekly <weekly>', 'Optional weekly usage text (e.g. "38% weekly limit used")')
  .option('--tool <tool>', 'Active tool name')
  .action(
    (opts: {
      client: string;
      state: string;
      task?: string;
      model?: string;
      effort?: string;
      weekly?: string;
      tool?: string;
    }) => {
      const client: ClientType = opts.client === 'gemini-cli' ? 'gemini-cli' : 'antigravity';
      const state: ActivityState = ACTIVITY_STATES.includes(opts.state as ActivityState)
        ? (opts.state as ActivityState)
        : 'coding';

      const next = updateState({
        client,
        state,
        ...(opts.task ? { task: opts.task } : {}),
        ...(opts.model ? { model: opts.model } : {}),
        ...(opts.effort ? { effort: normalizeEffort(opts.effort) } : {}),
        ...(opts.weekly ? { weeklyUsage: opts.weekly } : {}),
        ...(opts.tool ? { tool: opts.tool } : {}),
      });

      ensureDaemonStarted();
      console.log(pc.green(`✔ Updated RPC: [${next.client}] ${next.state} - ${next.task}`));
    }
  );

program
  .command('hook')
  .description('Internal lifecycle hook handler for Gemini CLI & Antigravity')
  .requiredOption('--client <client>', 'Client: gemini-cli or antigravity')
  .requiredOption('--event <event>', 'Lifecycle event name')
  .action(async (opts: { client: string; event: string }) => {
    const client: ClientType = opts.client === 'gemini-cli' ? 'gemini-cli' : 'antigravity';
    await handleHookCommand(client, opts.event);
  });

program
  .command('login')
  .alias('register')
  .description('Spin up a temporary localhost server to sign in with Discord and join the leaderboard')
  .option('--no-open', 'Do not automatically open the browser')
  .action(async (opts: { open: boolean }) => {
    const res = await loginToLeaderboard({ openBrowser: opts.open });
    if (res.ok && res.profile) {
      console.log(
        pc.green(`✔ Connected as @${res.profile.username} (${res.profile.displayName}) on the leaderboard!`)
      );
      console.log(
        pc.cyan('  View live leaderboard: https://icecreamplayzyt.github.io/antigravity-rpc/#leaderboard')
      );
    } else {
      console.error(pc.red(`✖ Discord login failed: ${res.error || 'Unknown error'}`));
      process.exit(1);
    }
  });

program
  .command('logout')
  .description('Leave the leaderboard and remove stored Discord sync credentials')
  .action(async () => {
    const res = await logoutFromLeaderboard();
    console.log(pc.green(`✔ ${res.message}`));
  });

program
  .command('upgrade')
  .alias('check-update')
  .description('Check GitHub Releases for a newer version and auto-update antigrav-rpc')
  .option('--check', 'Only check for updates without installing')
  .action(async (opts: { check?: boolean }) => {
    try {
      const info = await runCliUpgrade(Boolean(opts.check));
      if (!info.hasUpdate) {
        console.log(pc.green(`✔ antigrav-rpc is up to date (v${info.currentVersion}).`));
      } else if (opts.check) {
        console.log(
          pc.yellow(`Update available: v${info.currentVersion} -> v${info.latestVersion}`)
        );
        console.log(`Run ${pc.cyan('antigrav-rpc upgrade')} or visit ${info.releaseUrl}`);
      } else {
        console.log(pc.green(`✔ Updated antigrav-rpc to v${info.latestVersion}!`));
      }
    } catch (err) {
      console.error(
        pc.red(`✖ Update check failed: ${err instanceof Error ? err.message : String(err)}`)
      );
      process.exit(1);
    }
  });

program
  .command('daemon', { hidden: true })
  .description('Run the foreground Discord RPC daemon')
  .action(async () => {
    await runDaemon();
  });

program.parseAsync(process.argv).catch((err) => {
  console.error(err);
  process.exit(1);
});
