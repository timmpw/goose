/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  createContentGenerator,
  createContentGeneratorConfig,
  AuthType,
  preloadContentGenerator,
  resetPreloadedContentGenerator,
  validateModelConfig,
} from './contentGenerator.js';
import type { Config } from '../config/config.js';
import type { ContentGenerator } from './contentGenerator.js';

const anthropicMockState = vi.hoisted(() => ({
  generatorError: null as Error | null,
  createCount: 0,
  constructionGates: [] as Array<Promise<void> | undefined>,
  deferredErrors: [] as Array<Error | undefined>,
}));

vi.mock('./anthropicContentGenerator/index.js', () => ({
  createAnthropicContentGenerator: () => {
    if (anthropicMockState.generatorError) {
      throw anthropicMockState.generatorError;
    }
    const attempt = anthropicMockState.createCount;
    anthropicMockState.createCount += 1;
    const createGenerator = () => ({
      generateContent: async () => ({}),
      generateContentStream: async () =>
        (async function* () {
          yield {};
        })(),
      embedContent: async () => ({ embeddings: [] }),
    });
    const gate = anthropicMockState.constructionGates[attempt];
    if (!gate) {
      return createGenerator();
    }
    return gate.then(() => {
      const error = anthropicMockState.deferredErrors[attempt];
      if (error) throw error;
      return createGenerator();
    });
  },
}));

// The Config surface createContentGenerator reads, plus any `extra` methods.
const fakeConfig = (
  usageStatisticsEnabled = false,
  extra: Record<string, unknown> = {},
) =>
  ({
    getUsageStatisticsEnabled: () => usageStatisticsEnabled,
    getContentGeneratorConfig: () => ({}),
    getCliVersion: () => '1.0.0',
    getTelemetryEnabled: () => false,
    getSessionId: () => 'test-session',
    ...extra,
  }) as unknown as Config;

const anthropicGenerator = (config = fakeConfig()) =>
  createContentGenerator(
    {
      model: 'test-model',
      apiKey: 'test-key',
      baseUrl: 'https://10r.sokolov.io',
      authType: AuthType.USE_ANTHROPIC,
    },
    config,
  );

const embed = (generator: ContentGenerator, contents = 'hello') =>
  generator.embedContent({ model: 'test-model', contents });

const moduleNotFound = (message: string) =>
  Object.assign(new Error(message), { code: 'ERR_MODULE_NOT_FOUND' });

function resetMockState() {
  anthropicMockState.generatorError = null;
  anthropicMockState.createCount = 0;
  anthropicMockState.constructionGates = [];
  anthropicMockState.deferredErrors = [];
}

describe('createContentGenerator', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetMockState();
  });

  it('loads a provider once across concurrent first calls', async () => {
    const generator = await anthropicGenerator();

    expect(anthropicMockState.createCount).toBe(0);
    await Promise.all([embed(generator, 'one'), embed(generator, 'two')]);
    expect(anthropicMockState.createCount).toBe(1);
  });

  it('does not preload non-lazy content generators', async () => {
    const generator: ContentGenerator = {
      generateContent: vi.fn(),
      generateContentStream: vi.fn(),
      embedContent: vi.fn(),
    };

    await expect(preloadContentGenerator(generator)).resolves.toBeUndefined();
    resetPreloadedContentGenerator(generator);
    expect(generator.generateContent).not.toHaveBeenCalled();
    expect(generator.generateContentStream).not.toHaveBeenCalled();
    expect(generator.embedContent).not.toHaveBeenCalled();
  });

  it('loads a provider once across concurrent preload and first use', async () => {
    const generator = await anthropicGenerator();

    await Promise.all([preloadContentGenerator(generator), embed(generator)]);

    expect(anthropicMockState.createCount).toBe(1);
  });

  it('discards an unused preload after session configuration changes', async () => {
    const generator = await anthropicGenerator();

    await preloadContentGenerator(generator);
    resetPreloadedContentGenerator(generator);
    await embed(generator);

    expect(anthropicMockState.createCount).toBe(2);
  });

  it('does not discard a generator that has already been used', async () => {
    const generator = await anthropicGenerator();

    await preloadContentGenerator(generator);
    await embed(generator, 'first');
    resetPreloadedContentGenerator(generator);
    await embed(generator, 'second');

    expect(anthropicMockState.createCount).toBe(1);
  });

  it('does not discard an in-flight preload after real use begins', async () => {
    let releaseConstruction: () => void = () => undefined;
    anthropicMockState.constructionGates = [
      new Promise<void>((resolve) => {
        releaseConstruction = resolve;
      }),
    ];
    const generator = await anthropicGenerator();

    const preload = preloadContentGenerator(generator);
    await vi.waitFor(() => expect(anthropicMockState.createCount).toBe(1));
    const firstUse = embed(generator);
    resetPreloadedContentGenerator(generator);
    releaseConstruction();

    await expect(preload).resolves.toBeUndefined();
    await expect(firstUse).resolves.toEqual({ embeddings: [] });
    expect(anthropicMockState.createCount).toBe(1);
  });

  it('isolates a reset in-flight preload from the replacement first use', async () => {
    let releasePreload: () => void = () => undefined;
    let releaseFirstUse: () => void = () => undefined;
    const preloadError = new Error('discarded preload failed');
    anthropicMockState.constructionGates = [
      new Promise<void>((resolve) => {
        releasePreload = resolve;
      }),
      new Promise<void>((resolve) => {
        releaseFirstUse = resolve;
      }),
    ];
    anthropicMockState.deferredErrors = [preloadError];
    const generator = await anthropicGenerator();

    const discardedPreload = preloadContentGenerator(generator).catch(
      (error: unknown) => error,
    );
    await vi.waitFor(() => expect(anthropicMockState.createCount).toBe(1));
    resetPreloadedContentGenerator(generator);
    const firstUse = embed(generator);
    await vi.waitFor(() => expect(anthropicMockState.createCount).toBe(2));

    releaseFirstUse();
    await expect(firstUse).resolves.toEqual({ embeddings: [] });
    releasePreload();
    await expect(discardedPreload).resolves.toBe(preloadError);
    await expect(
      embed(generator, 'still uses the replacement'),
    ).resolves.toEqual({ embeddings: [] });
    expect(anthropicMockState.createCount).toBe(2);
  });

  it('memoizes preload rejection for the first use', async () => {
    const moduleError = moduleNotFound(
      "Cannot find module './anthropicContentGenerator-STALE.js'",
    );
    anthropicMockState.generatorError = moduleError;
    const generator = await anthropicGenerator();

    const preloadError = await preloadContentGenerator(generator).catch(
      (error: unknown) => error,
    );
    const firstUseError = await embed(generator).catch(
      (error: unknown) => error,
    );

    expect(preloadError).toBeInstanceOf(Error);
    expect(firstUseError).toBe(preloadError);
    expect((preloadError as Error).cause).toBe(moduleError);
  });

  it('should throw when the config has no authType', async () => {
    await expect(
      createContentGenerator(
        { model: 'test-model', apiKey: 'test-key' } as Parameters<
          typeof createContentGenerator
        >[0],
        fakeConfig(true),
      ),
    ).rejects.toThrow('must have an authType');
  });

  it.each([
    AuthType.USE_OPENAI,
    AuthType.USE_OPENAI_RESPONSES,
    AuthType.QWEN_OAUTH,
    AuthType.QWEN_SUBSCRIPTION,
    AuthType.USE_GEMINI,
    AuthType.USE_VERTEX_AI,
    'bogus',
  ])('fails fast for the non-10Router auth type %s', async (authType) => {
    await expect(
      createContentGenerator(
        {
          model: 'test-model',
          apiKey: 'test-key',
          authType,
        } as unknown as Parameters<typeof createContentGenerator>[0],
        fakeConfig(true),
      ),
    ).rejects.toThrow('not supported in 10Router');
    expect(anthropicMockState.createCount).toBe(0);
  });
});

describe('createContentGenerator - ERR_MODULE_NOT_FOUND handling', () => {
  const mockConfig = fakeConfig(true);

  beforeEach(() => {
    resetMockState();
    vi.resetModules();
  });

  // The friendly restart error naming `provider`, with the original cause.
  function expectRestartError(error: unknown, provider: RegExp, cause: Error) {
    expect(error).toBeInstanceOf(Error);
    const err = error as Error;
    expect(err.message).toMatch(
      /updated in the background and needs to be restarted/,
    );
    expect(err.message).toMatch(provider);
    expect(err.cause).toBe(cause);
  }

  it('should re-throw non-module errors unchanged', async () => {
    anthropicMockState.generatorError = new Error('network timeout');

    const generator = await anthropicGenerator(mockConfig);
    await expect(embed(generator)).rejects.toThrow('network timeout');
  });

  it('should throw friendly restart message with cause when dynamic import fails with ERR_MODULE_NOT_FOUND', async () => {
    const moduleError = moduleNotFound(
      "Cannot find module './anthropicContentGenerator-STALE.js'",
    );
    vi.doMock('./anthropicContentGenerator/index.js', () => {
      throw moduleError;
    });
    const { createContentGenerator: createWithMissingProvider } = await import(
      './contentGenerator.js'
    );

    try {
      const generator = await createWithMissingProvider(
        {
          model: 'test-model',
          apiKey: 'test-key',
          baseUrl: 'https://10r.sokolov.io',
          authType: AuthType.USE_ANTHROPIC,
        },
        mockConfig,
      );
      await embed(generator);
      expect.unreachable('should have thrown');
    } catch (error) {
      expectRestartError(error, /anthropic/, moduleError);
    }
  });
});

describe('createContentGeneratorConfig', () => {
  const mockConfig = {
    getProxy: () => undefined,
  } as unknown as Config;

  it('should preserve provided fields and set authType', () => {
    const cfg = createContentGeneratorConfig(
      mockConfig,
      AuthType.USE_ANTHROPIC,
      {
        model: 'claude-sonnet-4-5',
        apiKey: '10r_test_key_abcdefghijkl',
        baseUrl: 'https://10r.sokolov.io',
      },
    );
    expect(cfg.authType).toBe(AuthType.USE_ANTHROPIC);
    expect(cfg.model).toBe('claude-sonnet-4-5');
    expect(cfg.apiKey).toBe('10r_test_key_abcdefghijkl');
  });
});

describe('validateModelConfig', () => {
  it('requires an API key', () => {
    const result = validateModelConfig({
      authType: AuthType.USE_ANTHROPIC,
      model: 'claude-sonnet-4-5',
      baseUrl: 'https://10r.sokolov.io',
    });
    expect(result.valid).toBe(false);
  });
});
