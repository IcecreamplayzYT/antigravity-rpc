import { describe, it, expect } from 'vitest';
import {
  buildDiscordActivity,
  cleanModelName,
  computeEffectiveState,
  createDefaultState,
  DEFAULT_ASSET_BASE_URL,
  DEFAULT_CONFIG,
  formatCumulativeTime,
  formatWeeklyUsage,
  normalizeEffort,
  resolveSpriteKeys,
} from '../src/state.js';
import { parseModelIdentifier } from '../src/scanner.js';

describe('state, scanner & Discord activity formatting', () => {
  it('parses Antigravity transcript model slugs and UI strings cleanly', () => {
    expect(parseModelIdentifier('gemini-4-carbon-medium')).toEqual({
      model: 'Gemini 4 Carbon',
      effort: 'Med',
    });
    expect(parseModelIdentifier('Gemini 4 Carbon (Medium)')).toEqual({
      model: 'Gemini 4 Carbon',
      effort: 'Med',
    });
    expect(cleanModelName('Gemini 4 Hydrogen (High)')).toBe('Gemini 4 Hydrogen');
    expect(normalizeEffort('extrahigh')).toBe('Extrahigh');
  });

  it('formats cumulative session time and weekly usage cleanly', () => {
    expect(formatCumulativeTime(5400)).toBe('1h 30m total session time');
    expect(formatWeeklyUsage(18_450_000, 0)).toBe('18.45M weekly tokens');
    expect(formatWeeklyUsage(42_000_000, 100_000_000)).toBe('42% weekly limit used');
    expect(formatWeeklyUsage(0, 0, '36% weekly limit used')).toBe('36% weekly limit used');
  });

  it('resolves 30fps external GIF URLs without small circular badge or em dashes', () => {
    expect(resolveSpriteKeys('planning', 'Gemini 4 Carbon (Medium)', 'Med')).toEqual({
      largeImageKey: `${DEFAULT_ASSET_BASE_URL}/gemini_planning.gif`,
      largeImageText: 'Scheming · Gemini 4 Carbon · Effort: Med',
    });
  });

  it('transitions to sleeping after idleTimeoutMinutes and clear after clearTimeoutMinutes', () => {
    const now = 1_700_000_000_000;
    const state = { ...createDefaultState('antigravity', 'my-app'), state: 'coding' as const, updatedAt: now };

    expect(computeEffectiveState(state, DEFAULT_CONFIG, now + 5 * 60_000)).toBe('coding');
    expect(computeEffectiveState(state, DEFAULT_CONFIG, now + 11 * 60_000)).toBe('sleeping');
    expect(computeEffectiveState(state, DEFAULT_CONFIG, now + 31 * 60_000)).toBe('clear');
  });

  it('rotates subtitle 1 every 15s across task, cumulative time, and weekly usage while keeping subtitle 2 strictly as model', () => {
    const now = 1_700_000_000_000;
    const state = {
      ...createDefaultState('antigravity', 'Gemini-Rich Precense'),
      state: 'coding' as const,
      task: 'Cookin Code',
      model: 'Gemini 4 Carbon (Medium)',
      effort: 'Med' as const,
      sessionStart: now,
      updatedAt: now,
    };

    const slot0 = buildDiscordActivity(state, DEFAULT_CONFIG, now, 0, 5400, 12_500_000);
    expect(slot0?.details).toBe('Cookin Code');
    expect(slot0?.state).toBe('Gemini 4 Carbon');
    expect(slot0?.largeImageKey).toBe(`${DEFAULT_ASSET_BASE_URL}/gemini_coding.gif`);
    expect(slot0?.largeImageText).toBe('Cookin Code · Gemini 4 Carbon · Effort: Med');
    expect((slot0 as unknown as Record<string, unknown>).smallImageKey).toBeUndefined();
    expect(slot0?.buttons).toEqual([
      { label: 'Install antigrav-rpc', url: 'https://github.com/IcecreamplayzYT/antigravity-rpc' },
    ]);

    const slot1 = buildDiscordActivity(state, DEFAULT_CONFIG, now, 1, 5400, 12_500_000);
    expect(slot1?.details).toBe('1h 30m total session time');
    expect(slot1?.state).toBe('Gemini 4 Carbon');

    const slot2 = buildDiscordActivity(state, DEFAULT_CONFIG, now, 2, 5400, 12_500_000);
    expect(slot2?.details).toBe('12.50M weekly tokens');
    expect(slot2?.state).toBe('Gemini 4 Carbon');
  });
});
