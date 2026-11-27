import fs from 'node:fs';
import path from 'node:path';
import { ANTIGRAVITY_HOOKS_FILE, ANTIGRAVITY_SKILLS_DIR, GEMINI_CLI_SETTINGS_FILE, GEMINI_CLI_SKILLS_DIR, REPO_SKILL_DIR, } from './paths.js';
import { readJsonSafe, writeJsonAtomic } from './state.js';
function makeHookCommand(client, event) {
    return `gemini-rpc hook --client ${client} --event ${event}`;
}
/**
 * Safely merges gemini-rpc hooks into Gemini CLI's ~/.gemini/settings.json
 * without overwriting existing user settings or other hooks.
 */
export function mergeGeminiCliHooks(settingsPath = GEMINI_CLI_SETTINGS_FILE) {
    const existing = readJsonSafe(settingsPath) ?? {};
    const existingHooks = existing.hooks ?? {};
    const events = [
        { name: 'SessionStart', matcher: 'startup' },
        { name: 'BeforeAgent', matcher: '*' },
        { name: 'AfterAgent', matcher: '*' },
        { name: 'BeforeTool', matcher: '.*' },
        { name: 'AfterTool', matcher: '.*' },
        { name: 'SessionEnd', matcher: '*' },
    ];
    const nextHooks = { ...existingHooks };
    for (const evt of events) {
        const currentGroups = Array.isArray(nextHooks[evt.name])
            ? nextHooks[evt.name]
            : [];
        const filtered = currentGroups.filter((group) => {
            const hooks = Array.isArray(group.hooks) ? group.hooks : [];
            return !hooks.some((h) => String(h.name ?? '').startsWith('gemini-rpc-'));
        });
        filtered.push({
            matcher: evt.matcher,
            hooks: [
                {
                    name: `gemini-rpc-${evt.name.toLowerCase()}`,
                    type: 'command',
                    command: makeHookCommand('gemini-cli', evt.name),
                    timeout: 3000,
                },
            ],
        });
        nextHooks[evt.name] = filtered;
    }
    writeJsonAtomic(settingsPath, {
        ...existing,
        hooks: nextHooks,
    });
}
/**
 * Safely merges gemini-rpc hooks into Antigravity's ~/.gemini/config/hooks.json
 * without clobbering existing named hooks.
 */
export function mergeAntigravityHooks(hooksPath = ANTIGRAVITY_HOOKS_FILE) {
    const existing = readJsonSafe(hooksPath) ?? {};
    // Intentionally omit PreToolUse (security gate) so a missing binary can NEVER block tool calls!
    const geminiRpcHookSpec = {
        enabled: true,
        SessionStart: [
            {
                type: 'command',
                command: makeHookCommand('antigravity', 'SessionStart'),
                timeout: 10,
            },
        ],
        PreInvocation: [
            {
                type: 'command',
                command: makeHookCommand('antigravity', 'PreInvocation'),
                timeout: 10,
            },
        ],
        PostToolUse: [
            {
                matcher: '*',
                hooks: [
                    {
                        type: 'command',
                        command: makeHookCommand('antigravity', 'PostToolUse'),
                        timeout: 10,
                    },
                ],
            },
        ],
        PostInvocation: [
            {
                type: 'command',
                command: makeHookCommand('antigravity', 'PostInvocation'),
                timeout: 10,
            },
        ],
        Stop: [
            {
                type: 'command',
                command: makeHookCommand('antigravity', 'Stop'),
                timeout: 10,
            },
        ],
    };
    writeJsonAtomic(hooksPath, {
        ...existing,
        'gemini-rpc': geminiRpcHookSpec,
    });
}
export function installSkillFiles(sourceSkillDir = REPO_SKILL_DIR, targets = [ANTIGRAVITY_SKILLS_DIR, GEMINI_CLI_SKILLS_DIR]) {
    const sourceSkillMd = path.join(sourceSkillDir, 'SKILL.md');
    if (!fs.existsSync(sourceSkillMd)) {
        throw new Error(`Source SKILL.md not found at ${sourceSkillMd}`);
    }
    const installed = [];
    const content = fs.readFileSync(sourceSkillMd, 'utf8');
    for (const targetDir of targets) {
        fs.mkdirSync(targetDir, { recursive: true });
        const targetFile = path.join(targetDir, 'SKILL.md');
        fs.writeFileSync(targetFile, content, 'utf8');
        installed.push(targetFile);
    }
    return installed;
}
