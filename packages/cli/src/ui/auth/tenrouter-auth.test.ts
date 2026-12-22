/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import {
  buildTenrouterSetupInputs,
  tenrouterValidationErrorMessage,
} from './tenrouter-auth.js';

describe('tenrouter-auth', () => {
  it('puts the default model first and trims the key', () => {
    expect(
      buildTenrouterSetupInputs(
        '  10r_abcdefghijklmnop1234 ',
        ['glm-4.6', 'claude-sonnet-4-5', 'glm-4.5-flash'],
        'claude-sonnet-4-5',
      ),
    ).toEqual({
      baseUrl: 'https://10r.sokolov.io',
      apiKey: '10r_abcdefghijklmnop1234',
      modelIds: ['claude-sonnet-4-5', 'glm-4.6', 'glm-4.5-flash'],
    });
  });

  it('keeps the hub order without a default model', () => {
    expect(
      buildTenrouterSetupInputs('10r_x', ['a', 'b'], undefined).modelIds,
    ).toEqual(['a', 'b']);
  });

  it('maps each failure kind to its own message', () => {
    expect(
      tenrouterValidationErrorMessage({
        ok: false,
        kind: 'invalid',
        status: 401,
        message: 'rejected',
      }),
    ).toContain('Invalid 10Router API key');
    expect(
      tenrouterValidationErrorMessage({
        ok: false,
        kind: 'network',
        message: 'ENOTFOUND',
      }),
    ).toContain("Can't reach 10r.sokolov.io");
    expect(
      tenrouterValidationErrorMessage({
        ok: false,
        kind: 'server',
        status: 503,
        message: 'down',
      }),
    ).toContain('HTTP 503');
  });
});
