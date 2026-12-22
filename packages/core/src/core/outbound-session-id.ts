/**
 * @license
 * Copyright 2025 Qwen
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Config } from '../config/config.js';
import { retryContext } from '../utils/retryContext.js';
import {
  applyDynamicHeaderValues,
  hasDynamicPlaceholder,
  warnIfDynamicHeadersDisabled,
} from './outbound-dynamic-headers.js';

type FetchLike = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

export function wrapFetchWithSessionId<TFetch>(
  baseFetch: TFetch,
  config: Config,
  customHeaders?: Record<string, string>,
): TFetch {
  const fetchLike = baseFetch as FetchLike;
  // Only providers with dynamic placeholders need to expand custom headers.
  const expandsHeaders = Object.values(customHeaders ?? {}).some(
    (value) => typeof value === 'string' && hasDynamicPlaceholder(value),
  );
  if (expandsHeaders) warnIfDynamicHeadersDisabled(customHeaders, config);
  const wrapped: FetchLike = async (input, init) => {
    const singleAttempt = retryContext.getStore()?.singleAttempt;
    const requestInit: RequestInit | undefined = singleAttempt
      ? { ...init, redirect: 'error' }
      : init;
    if (!expandsHeaders) return fetchLike(input, requestInit);

    const headers = new Headers(
      input instanceof Request ? input.headers : undefined,
    );
    new Headers(requestInit?.headers).forEach((value, key) =>
      headers.set(key, value),
    );
    applyDynamicHeaderValues(headers, config);
    return fetchLike(input, { ...requestInit, headers });
  };

  return wrapped as TFetch;
}

export function buildSessionAwareFetch(
  runtimeFetch: unknown,
  config: Config,
  customHeaders?: Record<string, string>,
): typeof globalThis.fetch {
  const baseFetch =
    (runtimeFetch as typeof globalThis.fetch | undefined) ?? globalThis.fetch;
  return wrapFetchWithSessionId(baseFetch, config, customHeaders);
}
