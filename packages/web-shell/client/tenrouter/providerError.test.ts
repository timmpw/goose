/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import { parseProviderError } from './providerError';

describe('parseProviderError', () => {
  it('classifies a rate limit and unwraps the JSON message', () => {
    expect(
      parseProviderError(
        '[API Error: 429 {"type":"error","error":{"type":"rate_limit_error","message":"Too many requests, slow down"},"request_id":"req_0123456789"}]',
      ),
    ).toEqual({
      category: 'rateLimit',
      detail: 'Too many requests, slow down',
      requestId: 'req_0123456789',
    });
  });

  it('prefers context length over a plain 400 rejection', () => {
    expect(
      parseProviderError('400 prompt is too long: 250000 tokens > 200000')
        .category,
    ).toBe('contextLength');
    expect(
      parseProviderError('400 Bad Request: invalid_request').category,
    ).toBe('requestFailed');
  });

  it.each([
    ['401 Unauthorized: invalid api key', 'authentication'],
    ['529 Overloaded', 'server'],
    ['fetch failed: ECONNRESET', 'network'],
    ['Something odd happened', 'generic'],
  ])('reads "%s" as %s', (text, category) => {
    expect(parseProviderError(text).category).toBe(category);
  });

  it('treats an interrupted model stream as a network error', () => {
    expect(
      parseProviderError('terminated', 'model_stream_interrupted').category,
    ).toBe('network');
  });

  it('unpacks bracketed [code][message][trace] payloads', () => {
    expect(parseProviderError('[1113][Insufficient balance][trace-1]')).toEqual(
      {
        category: 'generic',
        detail: 'Insufficient balance',
        code: '1113',
      },
    );
  });
});
