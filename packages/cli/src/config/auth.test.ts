/**
 * @license
 * Copyright 2025 Qwen Team
 * SPDX-License-Identifier: Apache-2.0
 */

import { AuthType } from '@qwen-code/qwen-code-core/utils/auth-type.js';
import type { Config } from '@qwen-code/qwen-code-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hasTenrouterApiKey, validateAuthMethod } from './auth.js';
import * as settings from '@qwen-code/settings/config/settings.js';

vi.mock('@qwen-code/settings/config/settings.js', () => ({
  loadEnvironment: vi.fn(),
  loadSettings: vi.fn().mockReturnValue({
    merged: {},
  }),
}));

const configWithKey = (apiKey?: string) =>
  ({
    getModelsConfig: () => ({ getGenerationConfig: () => ({ apiKey }) }),
  }) as unknown as Config;

describe('validateAuthMethod', () => {
  beforeEach(() => {
    vi.stubEnv('TENROUTER_API_KEY', '');
    vi.mocked(settings.loadSettings).mockReturnValue({
      merged: {},
    } as ReturnType<typeof settings.loadSettings>);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('accepts Anthropic with TENROUTER_API_KEY in the environment', () => {
    vi.stubEnv('TENROUTER_API_KEY', '10r_abcdefghijklmnop');
    expect(validateAuthMethod(AuthType.USE_ANTHROPIC)).toBeNull();
  });

  it('accepts Anthropic with the key stored in settings.env', () => {
    vi.mocked(settings.loadSettings).mockReturnValue({
      merged: { env: { TENROUTER_API_KEY: '10r_abcdefghijklmnop' } },
    } as unknown as ReturnType<typeof settings.loadSettings>);
    expect(validateAuthMethod(AuthType.USE_ANTHROPIC)).toBeNull();
  });

  it('accepts Anthropic when the live generation config already has a key', () => {
    expect(
      validateAuthMethod(AuthType.USE_ANTHROPIC, configWithKey('10r_live')),
    ).toBeNull();
  });

  it('reports a missing 10Router key', () => {
    expect(validateAuthMethod(AuthType.USE_ANTHROPIC)).toContain(
      'TENROUTER_API_KEY not found',
    );
  });

  it.each([AuthType.USE_OPENAI, AuthType.USE_OPENAI_RESPONSES])(
    'accepts %s, the GPT route, with a 10Router key',
    (authType) => {
      vi.stubEnv('TENROUTER_API_KEY', '10r_abcdefghijklmnop');
      expect(validateAuthMethod(authType)).toBeNull();
    },
  );

  it.each([
    AuthType.QWEN_OAUTH,
    AuthType.QWEN_SUBSCRIPTION,
    AuthType.USE_GEMINI,
    AuthType.USE_VERTEX_AI,
  ])('rejects %s as unsupported in 10Router', (authType) => {
    vi.stubEnv('TENROUTER_API_KEY', '10r_abcdefghijklmnop');
    expect(validateAuthMethod(authType)).toContain(
      'is not supported in 10Router',
    );
  });
});

describe('hasTenrouterApiKey', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('ignores a whitespace-only key', () => {
    vi.stubEnv('TENROUTER_API_KEY', '   ');
    expect(hasTenrouterApiKey({}, configWithKey(undefined))).toBe(false);
  });
});
