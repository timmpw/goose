/**
 * @license
 * Copyright 2026 Qwen Team
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import type { Config } from '../config/config.js';
import {
  getEffectiveOmniUploadConfig,
  OmniUploadConfigError,
  requireEffectiveOmniUploadConfig,
} from './upload-config.js';

describe('getEffectiveOmniUploadConfig', () => {
  it('never resolves an upload channel', () => {
    expect(
      getEffectiveOmniUploadConfig({
        getContentGeneratorConfig: () => ({
          model: 'claude-sonnet-4-5',
          apiKey: 'key',
          baseUrl: 'https://10r.sokolov.io',
        }),
        getModel: () => 'claude-sonnet-4-5',
      } as unknown as Config),
    ).toBeUndefined();
  });

  it('fails closed when a caller requires an upload channel', () => {
    expect(() => requireEffectiveOmniUploadConfig({} as Config)).toThrow(
      OmniUploadConfigError,
    );
  });
});
