import { describe, expect, it } from 'vitest';
import {
  buildAuthProviderCatalog,
  parseAuthProviderInstallRequest,
} from './auth-provider-helpers.js';

const request = {
  providerId: 'tenrouter',
  protocol: 'anthropic',
  baseUrl: 'https://media.example/v1',
  apiKey: 'test-only',
  modelIds: ['claude-sonnet-4-5'],
};
describe('model purpose', () => {
  it.each(['voice', 'image', 'unknown'])(
    'rejects advancedConfig.purpose %s',
    (purpose) => {
      expect(
        parseAuthProviderInstallRequest({
          ...request,
          advancedConfig: { purpose },
        }),
      ).toMatchObject({ ok: false, code: 'invalid_model_purpose' });
    },
  );
});

describe('advanced form replacement', () => {
  it.each([true, false, 'true', 1, null, undefined])(
    'requires an explicit true boolean for %j',
    (replaceExisting) => {
      const parsed = parseAuthProviderInstallRequest({
        ...request,
        advancedConfig: { replaceExisting, contextWindowSize: 32768 },
      });
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) throw new Error('Request rejected');
      expect(parsed.value.advancedConfig).toEqual({
        ...(replaceExisting === true ? { replaceExisting: true } : {}),
        contextWindowSize: 32768,
      });
    },
  );
});

describe('buildAuthProviderCatalog', () => {
  it('lists only the 10Router provider', () => {
    const catalog = buildAuthProviderCatalog('/tmp/workspace');
    expect(catalog.workspaceCwd).toBe('/tmp/workspace');
    expect(catalog.providers.map((provider) => provider.id)).toEqual([
      'tenrouter',
    ]);
    expect(catalog.groups).toEqual([
      expect.objectContaining({
        id: 'tenrouter',
        label: '10Router',
        providerIds: ['tenrouter'],
      }),
    ]);
  });
});
