/**
 * @license
 * Copyright 2025 Qwen
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import { deriveWebSocketBase } from './voice-stream-session.js';

describe('deriveWebSocketBase', () => {
  it('maps https to wss and drops the OpenAI-compatible /v1 suffix', () => {
    expect(deriveWebSocketBase('https://hub.example.com/v1')).toBe(
      'wss://hub.example.com',
    );
  });

  it('keeps a path prefix and maps http to ws', () => {
    expect(deriveWebSocketBase('http://localhost:8080/proxy/v1/')).toBe(
      'ws://localhost:8080/proxy',
    );
  });
});
