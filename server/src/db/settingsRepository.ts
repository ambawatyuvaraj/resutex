import { eq } from 'drizzle-orm';
import { DEFAULT_SETTINGS, type AppSettings } from '@resutex/shared';
import type { DB } from './client';
import { settings } from './schema';

const SINGLETON = 'singleton';

/** Read/write the single-row app settings, merged over defaults. */
export function createSettingsRepository(db: DB) {
  function get(): AppSettings {
    const row = db.select().from(settings).where(eq(settings.id, SINGLETON)).get();
    const parsed = row ? (JSON.parse(row.data) as Partial<AppSettings>) : {};
    return {
      activeProvider: parsed.activeProvider ?? DEFAULT_SETTINGS.activeProvider,
      providerOrder: parsed.providerOrder ?? DEFAULT_SETTINGS.providerOrder,
      models: { ...DEFAULT_SETTINGS.models, ...(parsed.models ?? {}) },
      apiKeys: { ...DEFAULT_SETTINGS.apiKeys, ...(parsed.apiKeys ?? {}) },
      baseUrls: { ...DEFAULT_SETTINGS.baseUrls, ...(parsed.baseUrls ?? {}) },
      localVision: parsed.localVision ?? DEFAULT_SETTINGS.localVision,
      localUnload: parsed.localUnload ?? DEFAULT_SETTINGS.localUnload,
      preferences: { ...DEFAULT_SETTINGS.preferences, ...(parsed.preferences ?? {}) },
    };
  }

  return {
    get,
    update(patch: Partial<AppSettings>): AppSettings {
      const current = get();
      const next: AppSettings = {
        activeProvider: patch.activeProvider ?? current.activeProvider,
        providerOrder: patch.providerOrder ?? current.providerOrder,
        models: { ...current.models, ...(patch.models ?? {}) },
        apiKeys: { ...current.apiKeys, ...(patch.apiKeys ?? {}) },
        baseUrls: { ...current.baseUrls, ...(patch.baseUrls ?? {}) },
        localVision: patch.localVision ?? current.localVision,
        localUnload: patch.localUnload ?? current.localUnload,
        preferences: { ...current.preferences, ...(patch.preferences ?? {}) },
      };
      const data = JSON.stringify(next);
      db.insert(settings)
        .values({ id: SINGLETON, data })
        .onConflictDoUpdate({ target: settings.id, set: { data } })
        .run();
      return next;
    },
  };
}

export type SettingsRepository = ReturnType<typeof createSettingsRepository>;
