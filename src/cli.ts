#!/usr/bin/env node
import { Command } from 'commander';
import pc from 'picocolors';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { ACTIVITY_STATES, ActivityState, ClientType } from './types.js';
import {
  ANTIGRAVITY_HOOKS_FILE,
  CONFIG_FILE,
  DAEMON_LOG_FILE,
  DAEMON_PID_FILE,
  GEMINI_CLI_SETTINGS_FILE,
  SPRITES_DIR,
  STATE_FILE,
} from './paths.js';
import {
  buildDiscordActivity,
  loadConfig,
  loadState,
  loadStats,
  normalizeEffort,
  saveConfig,
  updateState,
} from './state.js';
import { ensureDaemonStarted, handleHookCommand, isDaemonRunning } from './hook.js';
import { runDaemon } from './daemon.js';
import { installSkillFiles, mergeAntigravityHooks, mergeGeminiCliHooks } from './setup.js';

const program = new Command();

program
  .name('gemini-rpc')
  .description('Discord Rich Presence for Gemini CLI and Antigravity')
  .version('1.0.0');

program
  .command('setup')
  .description('Configure Discord Client ID, install Gemini CLI & Antigravity hooks, and install the Agent Skill')
  .option('--client-id <id>', 'Discord Application Client ID')
  .option('--asset-base-url <url>', 'Optional HTTPS base URL for 30fps animated GIFs')
  .option('--no-hooks', 'Skip installing hooks')
  .option('--no-skill', 'Skip installing the Agent Skill')
  .action(async (opts: { clientId?: string; assetBaseUrl?: string; hooks: boolean; skill: boolean }) => {
    let clientId = opts.clientId || loadConfig().clientId;
    if (!clientId) {
      const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
      clientId = (await rl.question(pc.cyan('Enter your Discord Application Client ID: '))).trim();
      rl.close();
    }

    if (clientId || opts.assetBaseUrl) {
      saveConfig({
        ...(clientId ? { clientId } : {}),
        ...(opts.assetBaseUrl ? { assetBaseUrl: opts.assetBaseUrl } : {}),
      });
      console.log(pc.green(`✔ Saved config to ${CONFIG_FILE}`));
    } else {
      console.log(pc.yellow('⚠ No Client ID provided. You can set it later with `gemini-rpc setup --client-id <ID>`.'));
    }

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

    console.log('');
    console.log(pc.bold('30fps Animated Sprites:'));
    console.log(`  Base URL: ${pc.cyan(loadConfig().assetBaseUrl)}`);
  });

program
  .command('start')
  .description('Start the background Discord RPC daemon')
  .action(() => {
    const config = loadConfig();
    if (!config.clientId) {
      console.error(pc.red('Error: No Discord Client ID configured. Run `gemini-rpc setup --client-id <ID>` first.'));
      process.exit(1);
    }
    if (isDaemonRunning()) {
      console.log(pc.yellow('gemini-rpc daemon is already running.'));
      return;
    }
    const __filename = fileURLToPath(import.meta.url);
    const cliPath = path.join(path.dirname(__filename), 'cli.js');
    const child = spawn(process.execPath, [cliPath, 'daemon'], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    });
    child.unref();
    console.log(pc.green(`✔ Started gemini-rpc daemon (PID ${child.pid ?? 'unknown'})`));
  });

program
  .command('stop')
  .description('Stop the background Discord RPC daemon')
  .action(() => {
    if (!fs.existsSync(DAEMON_PID_FILE)) {
      console.log(pc.yellow('gemini-rpc daemon is not running.'));
      return;
    }
    const pid = Number(fs.readFileSync(DAEMON_PID_FILE, 'utf8').trim());
    try {
      process.kill(pid, 'SIGTERM');
      console.log(pc.green(`✔ Stopped gemini-rpc daemon (PID ${pid})`));
    } catch {
      fs.unlinkSync(DAEMON_PID_FILE);
      console.log(pc.yellow('Cleaned up stale PID file.'));
    }
  });

program
  .command('status')
  .description('Show daemon status, current state, and formatted Discord activity')
  .action(() => {
    const running = isDaemonRunning();
    const config = loadConfig();
    const state = loadState();
    const stats = loadStats();
    const cycleSlot = Math.floor(Date.now() / 15_000);
    const activity = buildDiscordActivity(state, config, Date.now(), cycleSlot, stats.totalActiveSeconds);

    console.log(pc.bold('gemini-rpc status'));
    console.log(`  Daemon:    ${running ? pc.green('running') : pc.red('stopped')}`);
    console.log(`  Client ID: ${config.clientId ? pc.cyan(config.clientId) : pc.yellow('not set')}`);
    console.log(`  State:     ${pc.cyan(STATE_FILE)}`);
    console.log(`  Log:       ${DAEMON_LOG_FILE}`);
    console.log('');
    console.log(pc.bold('Current State:'), state);
    console.log(pc.bold('Discord Activity:'), activity);
  });

program
  .command('update')
  .description('Update the current Discord Rich Presence status (used by agents & users)')
  .option('--client <client>', 'Client: antigravity or gemini-cli', 'antigravity')
  .option('--state <state>', `Activity state: ${ACTIVITY_STATES.join(', ')}`, 'coding')
  .option('--task <task>', 'Short description of current task')
  .option('--project <project>', 'Project or workspace name')
  .option('--model <model>', 'Active Gemini model name')
  .option('--effort <effort>', 'Effort level: Low, Med, High, Extrahigh')
  .option('--tool <tool>', 'Active tool name')
  .action(
    (opts: {
      client: string;
      state: string;
      task?: string;
      project?: string;
      model?: string;
      effort?: string;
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
        ...(opts.project ? { project: opts.project } : {}),
        ...(opts.model ? { model: opts.model } : {}),
        ...(opts.effort ? { effort: normalizeEffort(opts.effort) } : {}),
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
  .command('daemon', { hidden: true })
  .description('Run the foreground Discord RPC daemon')
  .action(async () => {
    await runDaemon();
  });

program.parseAsync(process.argv).catch((err) => {
  console.error(err);
  process.exit(1);
});
