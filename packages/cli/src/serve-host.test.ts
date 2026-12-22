/**
 * @license
 * Copyright 2026 Qwen Team
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import { cliServeHost } from './serve-host.js';

describe('cliServeHost', () => {
  it('ships no default sandbox image, so the sandbox needs explicit configuration', async () => {
    await expect(cliServeHost.getDefaultSandboxImage?.()).resolves.toBe(
      undefined,
    );
  });

  it('does not expose a self-update host', () => {
    expect(cliServeHost.selfUpdate).toBeUndefined();
  });
});
