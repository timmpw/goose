/**
 * @license
 * Copyright 2026 Qwen Code
 * SPDX-License-Identifier: Apache-2.0
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Config } from '@qwen-code/qwen-code-core';
import type { LoadedSettings } from '../config/settings.js';
import {
  AppEvent,
  appEvents,
  type StartupIdeConnectionStatus,
} from '../utils/events.js';
import {
  startEarlyStartupPrefetches,
  startPostRenderPrefetches,
} from './startup-prefetch.js';

const mockDebug = vi.hoisted(() => vi.fn());
const mockWarn = vi.hoisted(() => vi.fn());
const mockPreconnectApi = vi.hoisted(() => vi.fn());
const mockRecordStartupEvent = vi.hoisted(() => vi.fn());
const mockUpdateEventEmit = vi.hoisted(() => vi.fn());
const mockConnectIdeForStartup = vi.hoisted(() => vi.fn());
const mockDisconnectIde = vi.hoisted(() => vi.fn());
const mockGetIdeClientInstance = vi.hoisted(() =>
  vi.fn().mockResolvedValue({ disconnect: mockDisconnectIde }),
);
const mockInitializeTelemetry = vi.hoisted(() => vi.fn());
const mockStartBackgroundHousekeeping = vi.hoisted(() => vi.fn());

vi.mock('@qwen-code/qwen-code-core/utils/debugLogger.js', () => ({
  createDebugLogger: () => ({
    debug: mockDebug,
    warn: mockWarn,
  }),
}));

vi.mock('@qwen-code/qwen-code-core/ide/ide-client.js', () => ({
  IdeClient: { getInstance: () => mockGetIdeClientInstance() },
}));

vi.mock('@qwen-code/qwen-code-core/telemetry/sdk.js', () => ({
  initializeTelemetry: (...args: unknown[]) => mockInitializeTelemetry(...args),
}));

vi.mock('../utils/apiPreconnect.js', () => ({
  preconnectApi: (...args: unknown[]) => mockPreconnectApi(...args),
}));

vi.mock('@qwen-code/serve/support/utils/startupProfiler.js', () => ({
  recordStartupEvent: (...args: unknown[]) => mockRecordStartupEvent(...args),
}));

vi.mock('../utils/updateEventEmitter.js', () => ({
  updateEventEmitter: {
    emit: (...args: unknown[]) => mockUpdateEventEmit(...args),
  },
}));

vi.mock('@qwen-code/serve/support/i18n/index.js', () => ({
  t: (key: string, params?: Record<string, string | number>) =>
    params
      ? key.replace(/\{\{(\w+)\}\}/g, (match, name) =>
          name in params ? String(params[name]) : match,
        )
      : key,
}));

vi.mock('../core/initializer.js', () => ({
  connectIdeForStartup: (...args: unknown[]) =>
    mockConnectIdeForStartup(...args),
}));

vi.mock('../services/housekeeping/scheduler.js', () => ({
  startBackgroundHousekeeping: (...args: unknown[]) =>
    mockStartBackgroundHousekeeping(...args),
}));

function makeConfig(overrides: Partial<Config> = {}): Config {
  return {
    getModelsConfig: () => ({
      getCurrentAuthType: () => 'openai',
      getGenerationConfig: () => ({ baseUrl: 'https://api.openai.com/v1' }),
    }),
    getProxy: () => 'http://proxy.example',
    getProjectRoot: () => '/repo',
    getWorkingDir: () => '/repo',
    getIdeMode: () => true,
    isInteractive: () => true,
    ...overrides,
  } as unknown as Config;
}

function makeSettings(
  enableAutoUpdate: boolean | undefined = undefined,
): LoadedSettings {
  return {
    merged: {
      general: enableAutoUpdate === undefined ? {} : { enableAutoUpdate },
    },
  } as LoadedSettings;
}

describe('startupPrefetch', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    mockConnectIdeForStartup.mockResolvedValue(undefined);
    mockDisconnectIde.mockResolvedValue(undefined);
    mockGetIdeClientInstance.mockResolvedValue({
      disconnect: mockDisconnectIde,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function settle() {
    await vi.advanceTimersByTimeAsync(0);
    await vi.dynamicImportSettled();
  }

  function captureIdeConnectionStatuses() {
    const statuses: StartupIdeConnectionStatus[] = [];
    const listener = (status: StartupIdeConnectionStatus) => {
      statuses.push(status);
    };
    appEvents.on(AppEvent.StartupIdeConnectionStatusChanged, listener);
    return {
      statuses,
      stop: () => {
        appEvents.off(AppEvent.StartupIdeConnectionStatusChanged, listener);
      },
    };
  }

  it('starts API preconnect with resolved auth config', () => {
    const config = makeConfig();

    startEarlyStartupPrefetches(config);

    expect(mockPreconnectApi).toHaveBeenCalledWith('openai', {
      resolvedBaseUrl: 'https://api.openai.com/v1',
      proxy: 'http://proxy.example',
    });
  });

  it('does not record an unbalanced lifecycle event for API preconnect', () => {
    const config = makeConfig();

    startEarlyStartupPrefetches(config);

    expect(mockRecordStartupEvent).not.toHaveBeenCalledWith(
      'startup_prefetch_started',
      { name: 'api_preconnect' },
    );
  });

  it('starts early prefetch only once per config', () => {
    const config = makeConfig();

    startEarlyStartupPrefetches(config);
    startEarlyStartupPrefetches(config);

    expect(mockPreconnectApi).toHaveBeenCalledTimes(1);
  });

  it('skips preconnect errors without throwing', () => {
    const config = makeConfig({
      getModelsConfig: () => {
        throw new Error('bad config');
      },
    } as Partial<Config>);

    expect(() => startEarlyStartupPrefetches(config)).not.toThrow();
    expect(mockPreconnectApi).not.toHaveBeenCalled();
    expect(mockDebug).toHaveBeenCalled();
  });

  it('starts post-render tasks without awaiting completion', async () => {
    const config = makeConfig();
    mockConnectIdeForStartup.mockReturnValue(new Promise<void>(() => {}));

    startPostRenderPrefetches(config, makeSettings(), { connectIde: true });

    await settle();

    expect(mockConnectIdeForStartup).toHaveBeenCalledWith(config);
    expect(mockStartBackgroundHousekeeping).toHaveBeenCalledWith(
      config,
      expect.any(Object),
    );
  });

  it('requires connectIde option before connecting IDE', async () => {
    const config = makeConfig();
    const { statuses, stop } = captureIdeConnectionStatuses();

    try {
      startPostRenderPrefetches(config, makeSettings());

      await settle();

      expect(mockConnectIdeForStartup).not.toHaveBeenCalled();
      expect(statuses).toEqual([]);
    } finally {
      stop();
    }
  });

  it('does not connect IDE when IDE mode is disabled', async () => {
    const config = makeConfig({ getIdeMode: () => false } as Partial<Config>);
    const { statuses, stop } = captureIdeConnectionStatuses();

    try {
      startPostRenderPrefetches(config, makeSettings(), { connectIde: true });

      await settle();

      expect(mockConnectIdeForStartup).not.toHaveBeenCalled();
      expect(statuses).toEqual([]);
    } finally {
      stop();
    }
  });

  it('emits IDE connecting and connected statuses for deferred IDE startup', async () => {
    const config = makeConfig();
    const { statuses, stop } = captureIdeConnectionStatuses();

    try {
      startPostRenderPrefetches(config, makeSettings(), { connectIde: true });

      await settle();

      expect(statuses).toEqual([
        { state: 'connecting' },
        { state: 'connected' },
      ]);
    } finally {
      stop();
    }
  });

  it('fails deferred IDE connection when the startup connect hangs', async () => {
    vi.useFakeTimers();
    const config = makeConfig();
    const hangingConnect = new Promise<void>(() => {});
    mockConnectIdeForStartup.mockReturnValue(hangingConnect);
    const { statuses, stop } = captureIdeConnectionStatuses();

    try {
      startPostRenderPrefetches(config, makeSettings(), { connectIde: true });

      await settle();
      await vi.advanceTimersByTimeAsync(15_000);

      expect(statuses).toEqual([
        { state: 'connecting' },
        {
          state: 'failed',
          message: 'ide_connect timed out after 15000ms',
        },
      ]);
      expect(mockRecordStartupEvent).toHaveBeenCalledWith(
        'startup_prefetch_failed',
        { name: 'ide_connect' },
      );
      expect(mockWarn).toHaveBeenCalledWith(
        'ide_connect failed:',
        expect.objectContaining({
          message: 'ide_connect timed out after 15000ms',
        }),
      );
      expect(mockDisconnectIde).toHaveBeenCalledTimes(1);
    } finally {
      stop();
    }
  });

  it('disconnects IDE again if startup connect succeeds after timeout', async () => {
    vi.useFakeTimers();
    const config = makeConfig();
    let resolveConnect!: () => void;
    const delayedSuccess = new Promise<void>((resolve) => {
      resolveConnect = resolve;
    });
    mockConnectIdeForStartup.mockReturnValue(delayedSuccess);

    startPostRenderPrefetches(config, makeSettings(), { connectIde: true });

    await settle();
    await vi.advanceTimersByTimeAsync(15_000);
    await settle();

    expect(mockDisconnectIde).toHaveBeenCalledTimes(1);

    resolveConnect();
    await settle();

    expect(mockDisconnectIde).toHaveBeenCalledTimes(2);
    expect(mockWarn).toHaveBeenCalledWith(
      'ide_connect failed:',
      expect.objectContaining({
        message: 'ide_connect timed out after 15000ms',
      }),
    );
  });

  it('fails deferred IDE connection when the startup connect rejects quickly', async () => {
    const config = makeConfig();
    const error = new Error('connection refused');
    mockConnectIdeForStartup.mockRejectedValue(error);
    const { statuses, stop } = captureIdeConnectionStatuses();

    try {
      startPostRenderPrefetches(config, makeSettings(), { connectIde: true });

      await settle();

      expect(statuses).toEqual([
        { state: 'connecting' },
        { state: 'failed', message: 'connection refused' },
      ]);
      expect(mockRecordStartupEvent).toHaveBeenCalledWith(
        'startup_prefetch_failed',
        { name: 'ide_connect' },
      );
      expect(mockWarn).toHaveBeenCalledWith('ide_connect failed:', error);
      expect(mockDisconnectIde).not.toHaveBeenCalled();
    } finally {
      stop();
    }
  });

  it('logs the underlying IDE connection error after timeout', async () => {
    vi.useFakeTimers();
    const config = makeConfig();
    let rejectConnect!: (error: Error) => void;
    const delayedFailure = new Promise<void>((_, reject) => {
      rejectConnect = reject;
    });
    mockConnectIdeForStartup.mockReturnValue(delayedFailure);

    startPostRenderPrefetches(config, makeSettings(), { connectIde: true });

    await settle();
    await vi.advanceTimersByTimeAsync(15_000);

    const underlyingError = new Error('socket closed');
    rejectConnect(underlyingError);
    await settle();

    expect(mockWarn).toHaveBeenCalledWith(
      'ide_connect failed:',
      expect.objectContaining({
        message: 'ide_connect timed out after 15000ms',
      }),
    );
    expect(mockDebug).toHaveBeenCalledWith(
      'ide_connect underlying error after timeout:',
      underlyingError,
    );
  });

  it('initializes telemetry when requested', async () => {
    const config = makeConfig();

    startPostRenderPrefetches(config, makeSettings(), {
      initializeTelemetry: true,
    });

    await settle();

    expect(mockInitializeTelemetry).toHaveBeenCalledWith(config);
  });

  it('does not initialize telemetry unless requested', async () => {
    const config = makeConfig();

    startPostRenderPrefetches(config, makeSettings());

    await settle();

    expect(mockInitializeTelemetry).not.toHaveBeenCalled();
  });

  it('swallows telemetry initialization failures', async () => {
    const config = makeConfig();
    const error = new Error('otel unavailable');
    mockInitializeTelemetry.mockImplementation(() => {
      throw error;
    });

    expect(() =>
      startPostRenderPrefetches(config, makeSettings(), {
        initializeTelemetry: true,
      }),
    ).not.toThrow();

    await settle();

    expect(mockWarn).toHaveBeenCalledWith('telemetry_init failed:', error);
  });

  it('does not start housekeeping for non-interactive configs', async () => {
    const config = makeConfig({
      isInteractive: () => false,
    } as Partial<Config>);

    startPostRenderPrefetches(config, makeSettings());

    await settle();

    expect(mockStartBackgroundHousekeeping).not.toHaveBeenCalled();
  });

  it('starts post-render prefetch only once per config', async () => {
    const config = makeConfig();

    startPostRenderPrefetches(config, makeSettings());
    startPostRenderPrefetches(config, makeSettings());

    await settle();

    expect(mockStartBackgroundHousekeeping).toHaveBeenCalledTimes(1);
  });
});
