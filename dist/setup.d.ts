/**
 * Safely merges gemini-rpc hooks into Gemini CLI's ~/.gemini/settings.json
 * without overwriting existing user settings or other hooks.
 */
export declare function mergeGeminiCliHooks(settingsPath?: string): void;
/**
 * Safely merges gemini-rpc hooks into Antigravity's ~/.gemini/config/hooks.json
 * without clobbering existing named hooks.
 */
export declare function mergeAntigravityHooks(hooksPath?: string): void;
export declare function installSkillFiles(sourceSkillDir?: string, targets?: string[]): string[];
