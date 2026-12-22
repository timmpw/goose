/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { validateNonInteractiveAuth } from './validateNonInterActiveAuth.js';
import { AuthType } from '@qwen-code/qwen-code-core/utils/auth-type.js';
import { OutputFormat } from '@qwen-code/qwen-code-core/output/types.js';
import type { Config } from '@qwen-code/qwen-code-core';
import * as auth from './config/auth.js';
import { type LoadedSettings } from './config/settings.js';
import { JsonOutputAdapter } from './nonInteractive/io/JsonOutputAdapter.js';
import { StreamJsonOutputAdapter } from './nonInteractive/io/StreamJsonOutputAdapter.js';
import * as cleanupModule from './utils/cleanup.js';

const mockWriteStderrLine = vi.hoisted(() => vi.fn());

vi.mock('@qwen-code/serve/support/utils/stdioHelpers.js', () => ({
  writeStderrLine: mockWriteStderrLine,
  writeStdoutLine: vi.fn(),
  clearScreen: vi.fn(),
}));

type ModelsConfig = ReturnType<Config['getModelsConfig']>;

function createMockConfig(
  authType: AuthType | undefined,
  outputFormat: OutputFormat = OutputFormat.TEXT,
): Config {
  const modelsConfig = {
    getModel: vi.fn().mockReturnValue('claude-sonnet-4-5'),
    getCurrentAuthType: vi.fn().mockReturnValue(authType),
    getGenerationConfig: vi.fn().mockReturnValue({}),
  } as unknown as ModelsConfig;
  return {
    refreshAuth: vi.fn().mockResolvedValue(undefined),
    getOutputFormat: vi.fn().mockReturnValue(outputFormat),
    getIncludePartialMessages: vi.fn().mockReturnValue(false),
    getModelsConfig: vi.fn().mockReturnValue(modelsConfig),
  } as unknown as Config;
}

function createSettings(enforcedType?: AuthType): LoadedSettings {
  return {
    merged: { security: { auth: { enforcedType } } },
  } as unknown as LoadedSettings;
}

describe('validateNonInteractiveAuth', () => {
  beforeEach(() => {
    mockWriteStderrLine.mockClear();
    vi.spyOn(process, 'exit').mockImplementation((code) => {
      throw new Error(`process.exit(${code}) called`);
    });
    vi.spyOn(cleanupModule, 'runExitCleanup').mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('refreshes Anthropic auth when the 10Router key validates', async () => {
    vi.spyOn(auth, 'validateAuthMethod').mockReturnValue(null);
    const config = createMockConfig(AuthType.USE_ANTHROPIC);

    await expect(
      validateNonInteractiveAuth(undefined, config, createSettings()),
    ).resolves.toBe(config);
    expect(config.refreshAuth).toHaveBeenCalledWith(AuthType.USE_ANTHROPIC);
  });

  it('reports a missing 10Router key when no auth type resolves', async () => {
    const config = createMockConfig(undefined);

    await expect(
      validateNonInteractiveAuth(undefined, config, createSettings()),
    ).rejects.toThrow('process.exit(1) called');
    expect(mockWriteStderrLine).toHaveBeenCalledWith(
      expect.stringContaining('TENROUTER_API_KEY'),
    );
    expect(config.refreshAuth).not.toHaveBeenCalled();
  });

  it.each([
    AuthType.USE_OPENAI,
    AuthType.USE_OPENAI_RESPONSES,
    AuthType.QWEN_OAUTH,
    AuthType.USE_GEMINI,
  ])('rejects %s as unsupported in 10Router', async (authType) => {
    const config = createMockConfig(authType);

    await expect(
      validateNonInteractiveAuth(undefined, config, createSettings()),
    ).rejects.toThrow('process.exit(1) called');
    expect(mockWriteStderrLine).toHaveBeenCalledWith(
      expect.stringContaining('is not supported in 10Router'),
    );
    expect(config.refreshAuth).not.toHaveBeenCalled();
  });

  it('exits when validateAuthMethod returns an error', async () => {
    vi.spyOn(auth, 'validateAuthMethod').mockReturnValue('Auth error!');
    const config = createMockConfig(AuthType.USE_ANTHROPIC);

    await expect(
      validateNonInteractiveAuth(undefined, config, createSettings()),
    ).rejects.toThrow('process.exit(1) called');
    expect(mockWriteStderrLine).toHaveBeenCalledWith('Auth error!');
  });

  it('skips key validation when useExternalAuth is true', async () => {
    const validate = vi.spyOn(auth, 'validateAuthMethod');
    const config = createMockConfig(AuthType.USE_ANTHROPIC);

    await validateNonInteractiveAuth(true, config, createSettings());
    expect(validate).not.toHaveBeenCalled();
    expect(config.refreshAuth).toHaveBeenCalledWith(AuthType.USE_ANTHROPIC);
  });

  it('exits when the enforced auth type does not match', async () => {
    vi.spyOn(auth, 'validateAuthMethod').mockReturnValue(null);
    const config = createMockConfig(AuthType.USE_ANTHROPIC);

    await expect(
      validateNonInteractiveAuth(
        undefined,
        config,
        createSettings(AuthType.USE_OPENAI),
      ),
    ).rejects.toThrow('process.exit(1) called');
    expect(mockWriteStderrLine).toHaveBeenCalledWith(
      expect.stringContaining('The configured auth type is openai'),
    );
  });

  it.each([
    [OutputFormat.JSON, JsonOutputAdapter.prototype],
    [OutputFormat.STREAM_JSON, StreamJsonOutputAdapter.prototype],
  ] as const)(
    'emits an error result in %s mode',
    async (outputFormat, prototype) => {
      const emitResult = vi
        .spyOn(prototype, 'emitResult')
        .mockImplementation(() => {});
      const config = createMockConfig(undefined, outputFormat);

      await expect(
        validateNonInteractiveAuth(undefined, config, createSettings()),
      ).rejects.toThrow('process.exit(1) called');
      expect(emitResult).toHaveBeenCalledWith(
        expect.objectContaining({
          isError: true,
          errorMessage: expect.stringContaining('TENROUTER_API_KEY'),
        }),
      );
    },
  );
});
