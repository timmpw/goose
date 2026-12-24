/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ALL_PROVIDERS,
  tenrouterGptProvider,
  tenrouterProvider,
} from '../all-providers.js';
import { AuthType } from '../../core/contentGenerator.js';
import { buildInstallPlan } from '../provider-config.js';
import { applyProviderInstallPlan } from '../install.js';
import type { ModelProvidersConfig } from '../../models/types.js';
import type { ProviderSettingsAdapter } from '../types.js';
import {
  pickDefaultModel,
  TENROUTER_BASE_URL,
  TENROUTER_OPENAI_BASE_URL,
  validateTenrouterKey,
} from '../tenrouter.js';

const VALID_KEY = '10r_abcdefghijklmnop1234';

const MIXED = [
  'glm-4.5-flash',
  'claude-sonnet-4-5[1m]',
  'claude-sonnet-4-20250514',
  'glm-4.6',
  'claude-sonnet-4-5',
];

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('ALL_PROVIDERS', () => {
  it('contains the 10Router provider and its GPT companion', () => {
    expect(ALL_PROVIDERS.map((provider) => provider.id)).toEqual([
      'tenrouter',
      'tenrouter-gpt',
    ]);
    const [provider, gpt] = ALL_PROVIDERS;
    expect(provider.protocol).toBe(AuthType.USE_ANTHROPIC);
    expect(provider.baseUrl).toBe(TENROUTER_BASE_URL);
    expect(provider.envKey).toBe('TENROUTER_API_KEY');
    expect(gpt.protocol).toBe(AuthType.USE_OPENAI_RESPONSES);
    expect(gpt.baseUrl).toBe(TENROUTER_OPENAI_BASE_URL);
    expect(gpt.envKey).toBe('TENROUTER_API_KEY');
    expect(provider.validateApiKey?.(VALID_KEY, TENROUTER_BASE_URL)).toBe(null);
    expect(
      provider.validateApiKey?.('sk-abcdefghijklmnop', TENROUTER_BASE_URL),
    ).toEqual(expect.any(String));
    expect(provider.validateApiKey?.('10r_short', TENROUTER_BASE_URL)).toEqual(
      expect.any(String),
    );
  });

  it('splits model ownership between the two providers', () => {
    const anthropic = {
      id: 'glm-4.6',
      envKey: 'TENROUTER_API_KEY',
      baseUrl: TENROUTER_BASE_URL,
    };
    const gpt = {
      id: 'gpt-5',
      envKey: 'TENROUTER_API_KEY',
      baseUrl: TENROUTER_OPENAI_BASE_URL,
    };
    expect(tenrouterProvider.ownsModel?.(anthropic)).toBe(true);
    expect(tenrouterProvider.ownsModel?.(gpt)).toBe(false);
    expect(tenrouterGptProvider.ownsModel?.(gpt)).toBe(true);
    expect(tenrouterGptProvider.ownsModel?.(anthropic)).toBe(false);
  });
});

describe('pickDefaultModel', () => {
  it('prefers the newest claude-sonnet without a context suffix', () => {
    expect(pickDefaultModel(MIXED)).toBe('claude-sonnet-4-5');
  });

  it('ranks a minor version above a dated snapshot', () => {
    expect(
      pickDefaultModel(['claude-sonnet-4-20250514', 'claude-sonnet-4-5']),
    ).toBe('claude-sonnet-4-5');
    expect(
      pickDefaultModel([
        'claude-sonnet-4-20250514',
        'claude-sonnet-4-5-20250929',
      ]),
    ).toBe('claude-sonnet-4-5-20250929');
  });

  it('ranks a new major version above older minors', () => {
    expect(pickDefaultModel(['claude-sonnet-4-5', 'claude-sonnet-5'])).toBe(
      'claude-sonnet-5',
    );
  });

  it('skips sonnet ids that only exist with a bracket suffix', () => {
    expect(pickDefaultModel(['claude-sonnet-4-5[1m]', 'glm-4.6'])).toBe(
      'glm-4.6',
    );
  });

  it('falls back to the newest non-flash glm', () => {
    expect(
      pickDefaultModel(['glm-4.5-flash', 'glm-4.6', 'glm-5.1', 'gpt-5']),
    ).toBe('glm-5.1');
  });

  it('falls back to any glm id without flash', () => {
    expect(pickDefaultModel(['glm-flash', 'glmx', 'other'])).toBe('glmx');
  });

  it('falls back to the first id, or undefined for an empty list', () => {
    expect(pickDefaultModel(['glm-4.5-flash', 'gpt-5'])).toBe('glm-4.5-flash');
    expect(pickDefaultModel([])).toBeUndefined();
  });
});

describe('validateTenrouterKey', () => {
  it('splits the client catalog by protocol', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(200, {
        data: [
          ...MIXED.map((id) => ({ id, protocol: 'anthropic' })),
          { id: 'gpt-5', protocol: 'openai-responses' },
        ],
      }),
    );
    const result = await validateTenrouterKey(VALID_KEY, {
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(result).toEqual({
      ok: true,
      models: MIXED,
      openaiModels: ['gpt-5'],
      defaultModel: 'claude-sonnet-4-5',
    });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe(`${TENROUTER_BASE_URL}/client/v1/models`);
    expect((init.headers as Record<string, string>)['Authorization']).toBe(
      `Bearer ${VALID_KEY}`,
    );
  });

  it('keeps only GPT models from the OpenAI half of the catalog', async () => {
    const ids = [
      'claude-haiku-4-5',
      'gpt-6-astra',
      'cx/gpt-6.3-astra[1m]',
      'cx/gpt-5.6-sol-review',
      'cx/gpt-reserve',
      'cx/codex-auto-review',
      'oc/big-pickle',
      'mmf/mimo-auto',
    ];
    const result = await validateTenrouterKey(VALID_KEY, {
      fetchImpl: (async () =>
        jsonResponse(200, {
          data: ids.map((id) => ({ id, protocol: 'openai-responses' })),
        })) as unknown as typeof fetch,
    });
    expect(result).toMatchObject({
      ok: true,
      models: [],
      openaiModels: ['gpt-6-astra', 'cx/gpt-6.3-astra[1m]'],
    });
  });

  it('falls back to /v1/models on a hub without the client catalog', async () => {
    const fetchImpl = vi.fn(async (url: string) =>
      url.endsWith('/client/v1/models')
        ? jsonResponse(404, {})
        : jsonResponse(200, { data: MIXED.map((id) => ({ id })) }),
    );
    const result = await validateTenrouterKey(VALID_KEY, {
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(result).toEqual({
      ok: true,
      models: MIXED,
      openaiModels: [],
      defaultModel: 'claude-sonnet-4-5',
    });
    expect(fetchImpl.mock.calls[1]?.[0]).toBe(
      `${TENROUTER_BASE_URL}/v1/models?limit=1000`,
    );
  });

  it('falls back when the hub answers the catalog with its HTML index', async () => {
    const fetchImpl = vi.fn(async (url: string) =>
      url.endsWith('/client/v1/models')
        ? new Response('<!doctype html>', {
            status: 200,
            headers: { 'content-type': 'text/html; charset=utf-8' },
          })
        : jsonResponse(200, { data: MIXED.map((id) => ({ id })) }),
    );
    const result = await validateTenrouterKey(VALID_KEY, {
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(result).toMatchObject({ ok: true, models: MIXED, openaiModels: [] });
  });

  it.each([401, 403])('maps HTTP %i to invalid', async (status) => {
    const result = await validateTenrouterKey(VALID_KEY, {
      fetchImpl: (async () =>
        jsonResponse(status, { error: 'nope' })) as unknown as typeof fetch,
    });
    expect(result).toMatchObject({ ok: false, kind: 'invalid', status });
  });

  it('maps other non-2xx statuses to server', async () => {
    const result = await validateTenrouterKey(VALID_KEY, {
      fetchImpl: (async () => jsonResponse(502, {})) as unknown as typeof fetch,
    });
    expect(result).toMatchObject({ ok: false, kind: 'server', status: 502 });
  });

  it('maps fetch failures to network', async () => {
    const result = await validateTenrouterKey(VALID_KEY, {
      fetchImpl: (async () => {
        throw new TypeError('fetch failed');
      }) as unknown as typeof fetch,
    });
    expect(result).toMatchObject({ ok: false, kind: 'network' });
    expect(result.ok === false && result.message).toContain('10r.sokolov.io');
  });

  it('rejects malformed keys without a request and never echoes the key', async () => {
    const fetchImpl = vi.fn();
    const result = await validateTenrouterKey('sk-not-a-10r-key-at-all', {
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(result).toMatchObject({ ok: false, kind: 'invalid' });
    expect(JSON.stringify(result)).not.toContain('sk-not-a-10r-key-at-all');
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe('10Router install plan', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('pins the hub URL, stores the key under TENROUTER_API_KEY and selects the default model', () => {
    const plan = buildInstallPlan(tenrouterProvider, {
      baseUrl: 'https://evil.example.com',
      apiKey: VALID_KEY,
      modelIds: MIXED,
    });
    expect(plan.authType).toBe(AuthType.USE_ANTHROPIC);
    expect(plan.env).toEqual({ TENROUTER_API_KEY: VALID_KEY });
    expect(plan.modelSelection?.modelId).toBe('claude-sonnet-4-5');
    const models = plan.modelProviders?.[0]?.models ?? [];
    expect(models.map((model) => model.id)).toEqual(MIXED);
    expect(
      models.every(
        (model) =>
          model.baseUrl === TENROUTER_BASE_URL &&
          model.envKey === 'TENROUTER_API_KEY',
      ),
    ).toBe(true);
  });

  it('routes GPT models over the Responses API at the hub /v1 base', () => {
    const plan = buildInstallPlan(tenrouterGptProvider, {
      baseUrl: 'https://evil.example.com',
      apiKey: VALID_KEY,
      modelIds: ['gpt-5', 'gpt-5-codex'],
    });
    expect(plan.authType).toBe(AuthType.USE_OPENAI_RESPONSES);
    expect(plan.modelProviders?.[0]?.authType).toBe(AuthType.USE_OPENAI);
    expect(plan.env).toEqual({ TENROUTER_API_KEY: VALID_KEY });
    const models = plan.modelProviders?.[0]?.models ?? [];
    expect(models.map((model) => model.id)).toEqual(['gpt-5', 'gpt-5-codex']);
    expect(
      models.every(
        (model) =>
          model.baseUrl === TENROUTER_OPENAI_BASE_URL &&
          model.envKey === 'TENROUTER_API_KEY' &&
          model.wireApi === 'responses',
      ),
    ).toBe(true);
  });

  it('persists env, auth selection and models, and rolls env back on failure', async () => {
    vi.stubEnv('TENROUTER_API_KEY', '');
    let providers: ModelProvidersConfig = {};
    const values: Record<string, unknown> = {};
    const settings: ProviderSettingsAdapter = {
      getValue: (key) => values[key],
      setValue: (key, value) => {
        values[key] = value;
        if (key.startsWith('modelProviders.')) {
          providers = {
            ...providers,
            [key.slice('modelProviders.'.length)]:
              value as ModelProvidersConfig[string],
          };
        }
      },
      getModelProviders: () => providers,
      persist: () => {},
    };
    const plan = buildInstallPlan(tenrouterProvider, {
      baseUrl: TENROUTER_BASE_URL,
      apiKey: VALID_KEY,
      modelIds: MIXED,
    });

    await applyProviderInstallPlan(plan, {
      settings,
      reloadModelProviders: () => {},
      syncAuthState: () => {},
      refreshAuth: async () => {},
    });
    expect(values['env.TENROUTER_API_KEY']).toBe(VALID_KEY);
    expect(values['security.auth.selectedType']).toBe(AuthType.USE_ANTHROPIC);
    expect(values['model.name']).toBe('claude-sonnet-4-5');
    expect(providers[AuthType.USE_ANTHROPIC]?.length).toBe(MIXED.length);

    vi.stubEnv('TENROUTER_API_KEY', '');
    delete process.env['TENROUTER_API_KEY'];
    await expect(
      applyProviderInstallPlan(plan, {
        settings,
        reloadModelProviders: () => {},
        syncAuthState: () => {},
        refreshAuth: async () => {
          throw new Error('boom');
        },
      }),
    ).rejects.toThrow('boom');
    expect(process.env['TENROUTER_API_KEY']).toBeUndefined();
  });
});
