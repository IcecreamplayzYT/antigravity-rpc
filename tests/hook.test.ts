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

  it('maps Antigravity camelCase hook payloads (toolCall.name & modelName)', () => {
    const agyTool = mapHookEventToPatch('antigravity', 'PreToolUse', {
      modelName: 'gemini-4-carbon-medium',
      toolCall: { name: 'edit_file' },
    });
    expect(agyTool.client).toBe('antigravity');
    expect(agyTool.state).toBe('coding');
    expect(agyTool.task).toBe('Cookin Code');
    expect(agyTool.model).toBe('Gemini 4 Carbon');
    expect(agyTool.effort).toBe('Med');
  });
});
