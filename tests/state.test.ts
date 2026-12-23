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
  it('parses Antigravity transcript model slugs including dotted versions like Opus 5.5', () => {
    expect(parseModelIdentifier('claude-opus-5-5-medium')).toEqual({
      model: 'Claude Opus 5.5',
      effort: 'Med',
    });
    expect(parseModelIdentifier('claude-sonnet-5-5-high')).toEqual({
      model: 'Claude Sonnet 5.5',
      effort: 'High',
    });
    expect(parseModelIdentifier('gemini-2-5-pro')).toEqual({
      model: 'Gemini 2.5 Pro',
    });
    expect(parseModelIdentifier('gemini-4-carbon-medium')).toEqual({
      model: 'Gemini 4 Carbon',
      effort: 'Med',
    });
    expect(cleanModelName('Gemini 4 Hydrogen (High)')).toBe('Gemini 4 Hydrogen');
    expect(normalizeEffort('extrahigh')).toBe('Extrahigh');
  });

  it('formats cumulative session time and weekly tokens cleanly', () => {
    expect(formatCumulativeTime(5400)).toBe('1h 30m total session time');
    expect(formatWeeklyUsage(30_000_000, 0)).toBe('30M tokens this week');
    expect(formatWeeklyUsage(18_450_000, 0)).toBe('18.4M tokens this week');
    expect(formatWeeklyUsage(42_000_000, 100_000_000)).toBe('42% weekly limit used');
  });

  it('resolves 30fps external GIF URLs without small circular badge or em dashes', () => {
    expect(resolveSpriteKeys('planning', 'Claude Opus 5.5 (Medium)', 'Med')).toEqual({
      largeImageKey: `${DEFAULT_ASSET_BASE_URL}/gemini_planning.gif`,
      largeImageText: 'Scheming · Claude Opus 5.5 · Effort: Med',
    });
  });

  it('transitions to sleeping after idleTimeoutMinutes and clear after clearTimeoutMinutes', () => {
    const now = 1_700_000_000_000;
    const state = { ...createDefaultState('antigravity', 'my-app'), state: 'coding' as const, updatedAt: now };

    expect(computeEffectiveState(state, DEFAULT_CONFIG, now + 5 * 60_000)).toBe('coding');
    expect(computeEffectiveState(state, DEFAULT_CONFIG, now + 11 * 60_000)).toBe('sleeping');
    expect(computeEffectiveState(state, DEFAULT_CONFIG, now + 31 * 60_000)).toBe('clear');
  });

  it('rotates subtitle 1 across task, optional project, cumulative time, and weekly tokens', () => {
    const now = 1_700_000_000_000;
    const state = {
      ...createDefaultState('antigravity', 'my-cool-app'),
      state: 'coding' as const,
      task: 'Cookin Code',
      model: 'Claude Opus 5.5 (Medium)',
      effort: 'Med' as const,
      sessionStart: now,
      updatedAt: now,
    };

    const withProject = { ...DEFAULT_CONFIG, showProject: true };
    expect(buildDiscordActivity(state, withProject, now, 0, 5400, 30_000_000)?.buttons).toEqual([
      { label: 'Install antigrav-rpc', url: 'https://icecreamplayzyt.github.io/antigravity-rpc/' },
    ]);
    expect(buildDiscordActivity(state, withProject, now, 1, 5400, 30_000_000)?.details).toBe('Working on my-cool-app');
    expect(buildDiscordActivity(state, withProject, now, 2, 5400, 30_000_000)?.details).toBe('1h 30m total session time');
    expect(buildDiscordActivity(state, withProject, now, 3, 5400, 30_000_000)?.details).toBe('30M tokens this week');

    const withoutProject = { ...DEFAULT_CONFIG, showProject: false };
    expect(buildDiscordActivity(state, withoutProject, now, 1, 5400, 30_000_000)?.details).toBe('1h 30m total session time');
    expect(buildDiscordActivity(state, withoutProject, now, 2, 5400, 30_000_000)?.details).toBe('30M tokens this week');
  });
});
