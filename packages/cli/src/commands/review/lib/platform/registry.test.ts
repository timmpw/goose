/**
 * @license
 * Copyright 2026 Qwen Team
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import { detectPlatformKind, getPlatformReader } from './registry.js';
import { githubReader } from './github.js';

describe('platform registry', () => {
  it('always resolves GitHub', () => {
    expect(detectPlatformKind()).toBe('github');
    expect(detectPlatformKind({ host: 'ghe.example.com' })).toBe('github');
    expect(
      detectPlatformKind({ remoteUrl: 'git@gitlab.example.com:a/b/c.git' }),
    ).toBe('github');
    expect(getPlatformReader({ host: 'github.com' })).toBe(githubReader);
  });
});
