import { describe, it, expect } from 'vitest';
import {
  buildDiscordActivity,
  cleanModelName,
  computeEffectiveState,
  createDefaultState,
  DEFAULT_ASSET_BASE_URL,
  DEFAULT_CONFIG,
  formatCumulativeTime,
  normalizeEffort,
  resolveSpriteKeys,
} from '../src/state.js';

describe('state & Discord activity formatting', () => {
  it('strips effort suffixes from model names and normalizes effort levels', () => {
    expect(cleanModelName('Gemini 4 Hydrogen (Medium)')).toBe('Gemini 4 Hydrogen');
    expect(cleanModelName('Gemini 2.5 Pro High')).toBe('Gemini 2.5 Pro');
    expect(normalizeEffort('low')).toBe('Low');
    expect(normalizeEffort('medium')).toBe('Med');
    expect(normalizeEffort('high')).toBe('High');
    expect(normalizeEffort('extrahigh')).toBe('Extrahigh');
  });

  it('formats cumulative session time cleanly', () => {
    expect(formatCumulativeTime(45)).toBe('45s total session time');
    expect(formatCumulativeTime(1500)).toBe('25m total session time');
    expect(formatCumulativeTime(5400)).toBe('1h 30m total session time');
  });

  it('resolves 30fps external GIF URLs without small circular badge or em dashes', () => {
    expect(resolveSpriteKeys('planning', 'Gemini 4 Hydrogen (High)', 'High')).toEqual({
      largeImageKey: `${DEFAULT_ASSET_BASE_URL}/gemini_planning.gif`,
      largeImageText: 'Scheming · Gemini 4 Hydrogen · Effort: High',
    });

    expect(resolveSpriteKeys('swarm', 'Gemini 2.5 Pro', 'Med', '')).toEqual({
      largeImageKey: 'gemini_swarm_f0',
      largeImageText: 'Swarm Mode · Gemini 2.5 Pro · Effort: Med',
    });
  });

  it('transitions to sleeping after idleTimeoutMinutes and clear after clearTimeoutMinutes', () => {
    const now = 1_700_000_000_000;
    const state = { ...createDefaultState('antigravity', 'my-app'), state: 'coding' as const, updatedAt: now };

    expect(computeEffectiveState(state, DEFAULT_CONFIG, now + 5 * 60_000)).toBe('coding');
    expect(computeEffectiveState(state, DEFAULT_CONFIG, now + 11 * 60_000)).toBe('sleeping');
    expect(computeEffectiveState(state, DEFAULT_CONFIG, now + 31 * 60_000)).toBe('clear');
  });

  it('rotates subtitle 1 every 15s while keeping subtitle 2 strictly as the clean model name', () => {
    const now = 1_700_000_000_000;
    const state = {
      ...createDefaultState('antigravity', 'my-secret-repo'),
      state: 'coding' as const,
      task: 'Building 30fps sprites',
      model: 'Gemini 4 Hydrogen (High)',
      effort: 'High' as const,
      sessionStart: now,
      updatedAt: now,
    };

    const slot0 = buildDiscordActivity(state, DEFAULT_CONFIG, now, 0, 5400);
    expect(slot0).not.toBeNull();
    expect(slot0?.details).toBe('Building 30fps sprites');
    expect(slot0?.state).toBe('Gemini 4 Hydrogen');
    expect(slot0?.largeImageKey).toBe(`${DEFAULT_ASSET_BASE_URL}/gemini_coding.gif`);
    expect(slot0?.largeImageText).toBe('Cookin Code · Gemini 4 Hydrogen · Effort: High');
    expect((slot0 as unknown as Record<string, unknown>).smallImageKey).toBeUndefined();
    expect(slot0?.buttons).toEqual([
      { label: 'Install Antigravity RPC ->', url: 'https://github.com/IcecreamplayzYT/antigravity-rpc' },
    ]);

    const slot1 = buildDiscordActivity(state, DEFAULT_CONFIG, now, 1, 5400);
    expect(slot1?.details).toBe('1h 30m total session time');
    expect(slot1?.state).toBe('Gemini 4 Hydrogen');
  });
});
