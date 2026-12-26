import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { CONFIG_DIR } from './paths.js';
import { cleanModelName, normalizeEffort, readJsonSafe, writeJsonAtomic } from './state.js';
const SCANNER_CACHE_FILE = path.join(CONFIG_DIR, 'scanner-cache.json');
const MAX_ACTIVE_GAP_MS = 15 * 60_000; // Cap idle gaps > 15m between steps
const ONE_WEEK_MS = 7 * 24 * 3600_000;
/**
 * Converts slug model IDs like "gemini-4-carbon-medium" or "gemini-2.5-pro-high"
 * or UI strings like "Gemini 4 Carbon (Medium)" into { model, effort }.
 */
export function parseModelIdentifier(raw) {
    if (!raw)
        return {};
    const trimmed = raw.trim();
    if (!trimmed || trimmed.toLowerCase() === 'auto' || trimmed.toLowerCase() === 'none') {
        return {};
    }
    // Match parenthesized effort e.g. "Gemini 4 Carbon (Medium)"
    const parenMatch = trimmed.match(/^(.*?)\s*\((low|med|medium|high|extrahigh|extra[- ]high)\)\s*$/i);
    if (parenMatch) {
        return {
            model: cleanModelName(parenMatch[1]),
            effort: normalizeEffort(parenMatch[2]),
        };
    }
    // Match hyphenated slug e.g. "claude-opus-5-5-medium", "gemini-4-carbon-medium", "gemini-2-5-pro"
    if (trimmed.includes('-') && trimmed === trimmed.toLowerCase()) {
        const parts = trimmed.split('-').filter(Boolean);
        let effort;
        const last = parts[parts.length - 1];
        if (last && /^(low|med|medium|high|extrahigh)$/.test(last)) {
            effort = normalizeEffort(parts.pop());
        }
        // Merge consecutive numeric version parts: ["5", "5"] -> "5.5", ["2", "5"] -> "2.5"
        const merged = [];
        for (const p of parts) {
            if (/^\d+$/.test(p) &&
                merged.length > 0 &&
                /^\d+(\.\d+)*$/.test(merged[merged.length - 1])) {
                merged[merged.length - 1] = `${merged[merged.length - 1]}.${p}`;
            }
            else {
                merged.push(p);
            }
        }
        const formatted = merged
            .map((p) => {
            if (/^\d+(\.\d+)*$/.test(p))
                return p;
            if (p === 'cli')
                return 'CLI';
            return p.charAt(0).toUpperCase() + p.slice(1);
        })
            .join(' ');
        return {
            model: cleanModelName(formatted),
            ...(effort ? { effort } : {}),
        };
    }
    return { model: cleanModelName(trimmed) };
}
function scanSingleTranscript(filePath, weekCutoffMs) {
    let activeMs = 0;
    let prevMs = 0;
    let weeklyTokens = 0;
    let lastStepMs = 0;
    let lastModel;
    let lastEffort;
    const raw = fs.readFileSync(filePath, 'utf8');
    const lines = raw.split('\n');
    for (const line of lines) {
        if (!line.trim())
            continue;
        try {
            const obj = JSON.parse(line);
            const ts = obj.created_at ? Date.parse(obj.created_at) : NaN;
            if (Number.isFinite(ts)) {
                if (prevMs > 0 && ts >= prevMs) {
                    const delta = ts - prevMs;
                    if (delta <= MAX_ACTIVE_GAP_MS) {
                        activeMs += delta;
                    }
                    else {
                        activeMs += 30_000; // Credit 30s for opening prompt after an idle break
                    }
                }
                else if (prevMs === 0) {
                    activeMs += 30_000;
                }
                prevMs = ts;
                if (ts > lastStepMs)
                    lastStepMs = ts;
                if (ts >= weekCutoffMs) {
                    weeklyTokens +=
                        (obj.input_tokens ?? 0) + (obj.output_tokens ?? 0) + (obj.cache_read_tokens ?? 0);
                }
            }
            if (obj.model) {
                const parsed = parseModelIdentifier(obj.model);
                if (parsed.model)
                    lastModel = parsed.model;
                if (parsed.effort)
                    lastEffort = parsed.effort;
            }
            // Also detect <USER_SETTINGS_CHANGE> in user messages immediately!
            if (typeof obj.content === 'string' && obj.content.includes('Model Selection')) {
                const m = obj.content.match(/Model Selection` from .*? to ([^\n.<]+)/);
                if (m?.[1]) {
                    const parsed = parseModelIdentifier(m[1].trim());
                    if (parsed.model)
                        lastModel = parsed.model;
                    if (parsed.effort)
                        lastEffort = parsed.effort;
                }
            }
        }
        catch {
            // Ignore malformed JSONL lines
        }
    }
    return {
        activeSeconds: Math.round(activeMs / 1000),
        weeklyTokens,
        weeklyWindowStart: weekCutoffMs,
        lastStepMs,
        lastModel,
        lastEffort,
    };
}
function discoverTranscriptFiles() {
    const roots = [
        path.join(os.homedir(), '.gemini', 'antigravity', 'brain'),
        path.join(os.homedir(), '.gemini', 'antigravity-ide', 'brain'),
        path.join(os.homedir(), '.gemini', 'antigravity-cli', 'brain'),
    ];
    const found = [];
    for (const root of roots) {
        if (!fs.existsSync(root))
            continue;
        try {
            const entries = fs.readdirSync(root, { withFileTypes: true });
            for (const entry of entries) {
                if (!entry.isDirectory())
                    continue;
                const candidate = path.join(root, entry.name, '.system_generated', 'logs', 'transcript.jsonl');
                if (fs.existsSync(candidate)) {
                    found.push(candidate);
                }
            }
        }
        catch {
            // Ignore unreadable dirs
        }
    }
    return found;
}
export function scanAntigravityHistory(now = Date.now()) {
    const cache = readJsonSafe(SCANNER_CACHE_FILE) ?? { files: {} };
    const weekCutoffMs = now - ONE_WEEK_MS;
    const files = discoverTranscriptFiles();
    let dirty = false;
    let totalActiveSeconds = 0;
    let weeklyTokens = 0;
    let latestStepMs = 0;
    let latestModel;
    let latestEffort;
    for (const filePath of files) {
        try {
            const stat = fs.statSync(filePath);
            const cached = cache.files[filePath];
            // Re-scan if file changed or if cached weekly window drifted by > 6 hours
            const needsRescan = !cached ||
                cached.mtimeMs !== stat.mtimeMs ||
                cached.size !== stat.size ||
                Math.abs((cached.weeklyWindowStart ?? 0) - weekCutoffMs) > 6 * 3600_000;
            let summary;
            if (needsRescan) {
                const scanned = scanSingleTranscript(filePath, weekCutoffMs);
                summary = {
                    mtimeMs: stat.mtimeMs,
                    size: stat.size,
                    ...scanned,
                };
                cache.files[filePath] = summary;
                dirty = true;
            }
            else {
                summary = cached;
            }
            totalActiveSeconds += summary.activeSeconds;
            weeklyTokens += summary.weeklyTokens;
            const recency = Math.max(summary.lastStepMs, summary.mtimeMs);
            if (recency > latestStepMs && summary.lastModel) {
                latestStepMs = recency;
                latestModel = summary.lastModel;
                latestEffort = summary.lastEffort;
            }
        }
        catch {
            // Ignore transient file access errors
        }
    }
    if (dirty) {
        try {
            writeJsonAtomic(SCANNER_CACHE_FILE, cache);
        }
        catch {
            // Ignore cache write errors
        }
    }
    return {
        totalActiveSeconds,
        weeklyTokens,
        latestModel,
        latestEffort,
        latestStepMs,
    };
}
const GENERIC_PROJECTS = new Set(['scratch', 'workspace', 'tmp', 'temp', '.gemini', 'antigravity']);
/**
 * Extracts a real project folder name when working inside `~/.gemini/antigravity/scratch/<project>/...`.
 */
export function extractScratchSubproject(text) {
    if (!text)
        return undefined;
    const m = text.match(/[/\\]scratch[/\\]([A-Za-z0-9._-]+)(?:[/\\]|["'\s,}]|$)/i);
    if (m?.[1]) {
        const candidate = m[1].trim();
        if (candidate && !GENERIC_PROJECTS.has(candidate.toLowerCase()) && !/\.(7z|zip|tar|gz|json|md|txt|log)$/i.test(candidate)) {
            return candidate;
        }
    }
    return undefined;
}
export function classifyPromptText(text) {
    if (!text)
        return null;
    const trimmed = text.trim();
    if (!trimmed)
        return null;
    if (/(^|\s)\/swarm\b/i.test(trimmed) || /\bswarm\b/i.test(trimmed)) {
        return { state: 'swarm', task: 'Swarm Mode' };
    }
    if (/(^|\s)\/(plan|grill-me)\b/i.test(trimmed)) {
        return { state: 'planning', task: 'Scheming' };
    }
    return { state: 'thinking', task: 'Brainstorming' };
}
function classifyToolNameFromTranscript(name) {
    if (!name)
        return null;
    if (/swarm|invoke_subagent|define_subagent|manage_subagents|send_message/i.test(name)) {
        return { state: 'swarm', task: 'Swarm Mode' };
    }
    if (/write|edit|replace|create|patch|multi_edit/i.test(name)) {
        return { state: 'coding', task: 'Cookin Code' };
    }
    if (/run_command|run_shell|shell|bash|exec|terminal/i.test(name)) {
        return { state: 'terminal', task: 'Terminal Wizardry' };
    }
    if (/search|grep|find|read|view|list|inspect|fetch/i.test(name)) {
        return { state: 'searching', task: 'Digging Around' };
    }
    if (/plan|ask_question|update_steps|task_boundary/i.test(name)) {
        return { state: 'planning', task: 'Scheming' };
    }
    return null;
}
/**
 * Fast (<2ms) local filesystem reader: inspects only the single most recently
 * modified Antigravity transcript tail to detect model switches, swarms, and
 * prompt-driven state changes without waiting for full history rescans.
 */
export function readLiveSessionFromFilesystem(now = Date.now()) {
    const files = discoverTranscriptFiles();
    let newestPath = null;
    let newestMtime = 0;
    for (const fp of files) {
        try {
            const st = fs.statSync(fp);
            if (st.mtimeMs > newestMtime) {
                newestMtime = st.mtimeMs;
                newestPath = fp;
            }
        }
        catch {
            // ignore
        }
    }
    if (!newestPath || now - newestMtime > 10 * 60_000)
        return null;
    try {
        const stat = fs.statSync(newestPath);
        const readSize = Math.min(stat.size, 49_152);
        const fd = fs.openSync(newestPath, 'r');
        const buf = Buffer.alloc(readSize);
        fs.readSync(fd, buf, 0, readSize, stat.size - readSize);
        fs.closeSync(fd);
        const lines = buf.toString('utf8').split('\n').reverse();
        let model;
        let effort;
        let state;
        let task;
        let project;
        for (const line of lines) {
            if (!line.trim())
                continue;
            if (!project) {
                project = extractScratchSubproject(line);
            }
            try {
                const obj = JSON.parse(line);
                if (!model && typeof obj.content === 'string' && obj.content.includes('Model Selection')) {
                    const m = obj.content.match(/Model Selection` from .*? to ([^\n.<]+)/);
                    if (m?.[1]) {
                        const parsed = parseModelIdentifier(m[1].trim());
                        if (parsed.model)
                            model = parsed.model;
                        if (parsed.effort)
                            effort = parsed.effort;
                    }
                }
                if (!model && obj.model) {
                    const parsed = parseModelIdentifier(obj.model);
                    if (parsed.model)
                        model = parsed.model;
                    if (parsed.effort)
                        effort = parsed.effort;
                }
                if (!state) {
                    const entryTs = obj.created_at ? Date.parse(obj.created_at) : newestMtime;
                    const isRecent = Number.isFinite(entryTs) && now - entryTs < 90_000;
                    if (isRecent) {
                        // Check explicit tool calls (including swarm & invoke_subagent)
                        const toolNames = [];
                        if (obj.tool_name)
                            toolNames.push(obj.tool_name);
                        if (obj.name)
                            toolNames.push(obj.name);
                        if (Array.isArray(obj.tool_calls)) {
                            for (const tc of obj.tool_calls) {
                                if (tc.name)
                                    toolNames.push(tc.name);
                                if (tc.function?.name)
                                    toolNames.push(tc.function.name);
                            }
                        }
                        for (const tn of toolNames) {
                            const mapped = classifyToolNameFromTranscript(tn);
                            if (mapped) {
                                state = mapped.state;
                                task = mapped.task;
                                break;
                            }
                        }
                        // Check raw line for swarm / subagent invocations or user prompt commands
                        if (!state && typeof obj.content === 'string') {
                            if (/"name"\s*:\s*"(swarm|invoke_subagent|define_subagent)"/i.test(line)) {
                                state = 'swarm';
                                task = 'Swarm Mode';
                            }
                            else if (obj.role === 'user' || obj.type === 'user_message') {
                                const fromPrompt = classifyPromptText(obj.content);
                                if (fromPrompt) {
                                    state = fromPrompt.state;
                                    task = fromPrompt.task;
                                }
                            }
                        }
                    }
                }
                if (model && state && project)
                    break;
            }
            catch {
                // Ignore partial first line
            }
        }
        return { model, effort, state, task, project, mtimeMs: newestMtime };
    }
    catch {
        return null;
    }
}
/** Reads just the tail of a single transcript.jsonl for fast hook model lookup. */
export function readLatestModelFromTranscript(transcriptPath) {
    if (!transcriptPath || !fs.existsSync(transcriptPath))
        return {};
    try {
        const stat = fs.statSync(transcriptPath);
        const readSize = Math.min(stat.size, 32_768);
        const fd = fs.openSync(transcriptPath, 'r');
        const buf = Buffer.alloc(readSize);
        fs.readSync(fd, buf, 0, readSize, stat.size - readSize);
        fs.closeSync(fd);
        const lines = buf.toString('utf8').split('\n').reverse();
        let foundModel;
        let foundEffort;
        for (const line of lines) {
            if (!line.trim())
                continue;
            try {
                const obj = JSON.parse(line);
                if (typeof obj.content === 'string' && obj.content.includes('Model Selection')) {
                    const m = obj.content.match(/Model Selection` from .*? to ([^\n.<]+)/);
                    if (m?.[1]) {
                        const parsed = parseModelIdentifier(m[1].trim());
                        if (parsed.model)
                            return parsed;
                    }
                }
                if (obj.model && !foundModel) {
                    const parsed = parseModelIdentifier(obj.model);
                    foundModel = parsed.model;
                    foundEffort = parsed.effort;
                    if (foundModel)
                        return { model: foundModel, effort: foundEffort };
                }
            }
            catch {
                // Ignore partial first line
            }
        }
    }
    catch {
        // Ignore read errors
    }
    return {};
}
