/**
 * @license
 * Copyright 2025 Qwen
 * SPDX-License-Identifier: Apache-2.0
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Config } from '../config/config.js';
import { retryContext } from '../utils/retryContext.js';
import {
  buildSessionAwareFetch,
  wrapFetchWithSessionId,
} from './outbound-session-id.js';

function config(sessionId = 'session-1'): Config {
  return {
    getSessionId: vi.fn().mockReturnValue(sessionId),
  } as unknown as Config;
}

describe('outbound session ID', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('passes requests through untouched without dynamic custom headers', async () => {
    const baseFetch = vi.fn(
      async (_input: string | URL | Request, _init?: RequestInit) =>
        new Response(),
    );
    const wrappedFetch = wrapFetchWithSessionId(baseFetch, config());
    const init = { headers: { 'X-Existing': 'value' } };

    await wrappedFetch('https://10r.sokolov.io/v1/messages', init);

    expect(baseFetch).toHaveBeenCalledWith(
      'https://10r.sokolov.io/v1/messages',
      init,
    );
    expect(
      new Headers(baseFetch.mock.calls[0][1]?.headers).has('session_id'),
    ).toBe(false);
  });

  it.each([
    'https://10r.sokolov.io/v1/messages',
    'https://gateway.example.com/v1/messages',
  ])('rejects redirects only on single-attempt requests to %s', async (url) => {
    const fetchStub = vi.fn(
      async (_input: string | URL | Request, _init?: RequestInit) =>
        new Response(),
    );
    const fetch = buildSessionAwareFetch(fetchStub, config());
    const init: RequestInit = { method: 'POST', redirect: 'follow' };

    await retryContext.run(
      {
        attempt: 1,
        retryTotalDelayMs: 0,
        requestSetupMs: 0,
        singleAttempt: true,
      },
      () => fetch(url, init),
    );
    await fetch(url, init);

    expect(fetchStub).toHaveBeenNthCalledWith(
      1,
      url,
      expect.objectContaining({ method: 'POST', redirect: 'error' }),
    );
    expect(fetchStub).toHaveBeenNthCalledWith(
      2,
      url,
      expect.objectContaining({ method: 'POST', redirect: 'follow' }),
    );
  });

  it('falls back to globalThis.fetch when no runtime fetch exists', async () => {
    const fetchStub = vi.fn(
      async (_input: string | URL | Request, _init?: RequestInit) =>
        new Response(),
    );
    vi.stubGlobal('fetch', fetchStub);
    const sessionAwareFetch = buildSessionAwareFetch(undefined, config());

    await sessionAwareFetch('https://10r.sokolov.io/v1/messages');

    expect(fetchStub).toHaveBeenCalledTimes(1);
  });
});
