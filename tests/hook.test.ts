import { describe, it, expect } from 'vitest';
import { mapHookEventToPatch, mapToolToActivity } from '../src/hook.js';

describe('hook event & tool mapping', () => {
  it('maps coding, terminal, searching, planning, and swarm tools', () => {
    expect(mapToolToActivity('write_file').state).toBe('coding');
    expect(mapToolToActivity('run_shell_command').state).toBe('terminal');
    expect(mapToolToActivity('search_web').state).toBe('searching');
    expect(mapToolToActivity('swarm').state).toBe('swarm');
    expect(mapToolToActivity('update_steps').state).toBe('planning');
  });

  it('maps Gemini CLI and Antigravity lifecycle events', () => {
    const gStart = mapHookEventToPatch('gemini-cli', 'SessionStart', { project_dir: '/tmp/cool-repo' });
    expect(gStart.client).toBe('gemini-cli');
    expect(gStart.project).toBe('cool-repo');
    expect(gStart.state).toBe('idle');

    const agyTool = mapHookEventToPatch('antigravity', 'PreToolUse', { tool_name: 'run_command' });
    expect(agyTool.client).toBe('antigravity');
    expect(agyTool.state).toBe('terminal');
    expect(agyTool.task).toBe('Running (run_command)');
  });
});
