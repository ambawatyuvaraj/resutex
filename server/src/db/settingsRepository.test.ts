import { describe, it, expect, beforeEach } from 'vitest';
import { DEFAULT_SETTINGS } from '@resutex/shared';
import { createDb } from './client';
import { createSettingsRepository } from './settingsRepository';

let repo: ReturnType<typeof createSettingsRepository>;

beforeEach(() => {
  repo = createSettingsRepository(createDb(':memory:'));
});

describe('settings repository', () => {
  it('returns defaults when nothing is stored', () => {
    expect(repo.get()).toEqual(DEFAULT_SETTINGS);
  });

  it('persists a partial update merged over defaults', () => {
    repo.update({ activeProvider: 'mistral' });
    const settings = repo.get();
    expect(settings.activeProvider).toBe('mistral');
    expect(settings.preferences).toEqual(DEFAULT_SETTINGS.preferences);
  });

  it('deep-merges preferences rather than replacing them', () => {
    repo.update({ preferences: { ...DEFAULT_SETTINGS.preferences, applyMode: 'auto' } });
    const settings = repo.get();
    expect(settings.preferences.applyMode).toBe('auto');
    expect(settings.preferences.theme).toBe(DEFAULT_SETTINGS.preferences.theme);
  });

  it('accumulates API keys across updates', () => {
    repo.update({ apiKeys: { groq: 'sk-1' } });
    repo.update({ apiKeys: { mistral: 'sk-2' } });
    expect(repo.get().apiKeys).toEqual({ groq: 'sk-1', mistral: 'sk-2' });
  });
});
