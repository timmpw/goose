/**
 * @license
 * Copyright 2025 Qwen Team
 * SPDX-License-Identifier: Apache-2.0
 */

// eslint-disable-next-line import/no-internal-modules -- The SDK only exports validators from its schema module.
import { zAuthMethod } from '@agentclientprotocol/sdk/dist/schema/zod.gen.js';
import { describe, expect, it } from 'vitest';
import { AuthType } from '@qwen-code/qwen-code-core/utils/auth-type.js';
import {
  TENROUTER_AUTH_METHOD_ID,
  buildAuthMethods,
  pickAuthMethodsForAuthRequired,
} from './authMethods.js';

describe('ACP auth methods', () => {
  it('advertises only the 10Router API key method', () => {
    expect(buildAuthMethods().map((method) => method.id)).toEqual([
      '10router-api-key',
    ]);
    expect(TENROUTER_AUTH_METHOD_ID).toBe('10router-api-key');
  });

  it('produces methods that pass ACP validation', () => {
    expect(zAuthMethod.parse(buildAuthMethods()[0])).toMatchObject({
      id: TENROUTER_AUTH_METHOD_ID,
    });
    expect(buildAuthMethods()[0]).not.toHaveProperty('type');
  });

  it('offers a one-shot terminal when requested', () => {
    const methods = pickAuthMethodsForAuthRequired(undefined, undefined, true);
    expect(zAuthMethod.parse(methods[0])).toMatchObject({
      id: TENROUTER_AUTH_METHOD_ID,
      type: 'terminal',
      args: ['--no-acp', '--no-experimental-acp'],
      env: { QWEN_ACP_TERMINAL_AUTH: '1' },
    });
  });

  it.each(['openai', 'qwen-oauth', 'not-a-real-auth-type', undefined])(
    'offers the 10Router method for a stored %s selection',
    (selected) => {
      expect(
        pickAuthMethodsForAuthRequired(selected).map((method) => method.id),
      ).toEqual([TENROUTER_AUTH_METHOD_ID]);
    },
  );

  it('honours an enforced Anthropic policy', () => {
    expect(
      pickAuthMethodsForAuthRequired(undefined, AuthType.USE_ANTHROPIC).map(
        (method) => method.id,
      ),
    ).toEqual([TENROUTER_AUTH_METHOD_ID]);
  });

  it('offers nothing when policy enforces an unsupported auth type', () => {
    expect(
      pickAuthMethodsForAuthRequired(AuthType.USE_OPENAI, AuthType.QWEN_OAUTH),
    ).toEqual([]);
    expect(
      pickAuthMethodsForAuthRequired(undefined, AuthType.USE_OPENAI, true),
    ).toEqual([]);
  });
});
