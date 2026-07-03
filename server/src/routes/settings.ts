import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { AppSettings, PublicSettings } from '@resutex/shared';
import type { SettingsRepository } from '../db/settingsRepository';
import { configuredProviders, buildProviderById, aiErrorMessage, type Env } from '../ai/providers';
import { requireAdmin } from '../auth/guards';

/** Strip secrets: never send API keys to the client, only which providers are configured. */
function toPublic(settings: AppSettings, env: Env): PublicSettings {
  return {
    activeProvider: settings.activeProvider,
    providerOrder: settings.providerOrder,
    models: settings.models,
    baseUrls: settings.baseUrls,
    localVision: settings.localVision,
    localUnload: settings.localUnload,
    preferences: settings.preferences,
    configuredProviders: configuredProviders(settings, env),
  };
}

const UpdateBody = z.object({
  activeProvider: z.string().optional(),
  providerOrder: z.array(z.string()).optional(),
  models: z.record(z.string(), z.string()).optional(),
  apiKeys: z.record(z.string(), z.string()).optional(),
  // Base-URL overrides (local model). Empty disables; otherwise require http(s).
  baseUrls: z
    .record(
      z.string(),
      z.string().refine((v) => v === '' || /^https?:\/\//i.test(v), 'Use an http(s):// URL.'),
    )
    .optional(),
  localVision: z.boolean().optional(),
  localUnload: z.boolean().optional(),
  preferences: z
    .object({
      applyMode: z.enum(['review', 'auto']).optional(),
      atsAutoRun: z.boolean().optional(),
      theme: z.enum(['light', 'dark', 'system']).optional(),
    })
    .optional(),
});

const TestBody = z.object({
  provider: z.string(),
  baseUrl: z.string().optional(),
  apiKey: z.string().optional(),
  model: z.string().optional(),
});

export async function settingsRoutes(
  app: FastifyInstance,
  repo: SettingsRepository,
  env: Env,
): Promise<void> {
  // Public: the settings carry no secrets (keys are stripped), and guests need
  // to know the active provider / which providers are configured.
  app.get('/settings', async () => toPublic(repo.get(), env));

  // Only an admin can change the shared AI provider / API keys / settings.
  app.put('/settings', { preHandler: requireAdmin }, async (request, reply) => {
    const parsed = UpdateBody.safeParse(request.body ?? {});
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid settings', issues: parsed.error.issues });
    }
    const updated = repo.update(parsed.data as Partial<AppSettings>);
    return toPublic(updated, env);
  });

  // Admin: live-test a provider. Uses the form values merged over saved settings
  // so you can verify BEFORE saving — confirms the endpoint is reachable, the key
  // works, and (for a local server) the model is actually loaded.
  app.post('/settings/test', { preHandler: requireAdmin }, async (request, reply) => {
    const parsed = TestBody.safeParse(request.body ?? {});
    if (!parsed.success) return reply.status(400).send({ ok: false, error: 'Invalid test request' });
    const { provider, baseUrl, apiKey, model } = parsed.data;

    const saved = repo.get();
    const merged: AppSettings = {
      ...saved,
      baseUrls: {
        ...saved.baseUrls,
        ...(provider === 'local' && baseUrl !== undefined ? { local: baseUrl } : {}),
      },
      apiKeys: { ...saved.apiKeys, ...(apiKey ? { [provider]: apiKey } : {}) },
      models: { ...saved.models, ...(model ? { [provider]: model } : {}) },
    };

    const p = buildProviderById(merged, env, provider);
    if (!p) {
      return reply.send({
        ok: false,
        error: provider === 'local' ? 'Set the server URL first.' : 'Add an API key first.',
      });
    }
    try {
      const out = await p.chat({
        messages: [{ role: 'user', content: 'Reply with the single word OK.' }],
        temperature: 0,
        maxTokens: 32,
      });
      return reply.send({ ok: true, label: p.label, reply: out.trim().slice(0, 80) });
    } catch (err) {
      return reply.send({ ok: false, error: aiErrorMessage(err) });
    }
  });
}
