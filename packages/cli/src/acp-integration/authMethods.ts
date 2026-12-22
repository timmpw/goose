/**
 * @license
 * Copyright 2025 Qwen Team
 * SPDX-License-Identifier: Apache-2.0
 */

import type { AuthMethod } from '@agentclientprotocol/sdk';
import { AuthType } from '@qwen-code/qwen-code-core/utils/auth-type.js';

export const TENROUTER_AUTH_METHOD_ID = '10router-api-key';

export function buildAuthMethods(terminal = false): AuthMethod[] {
  if (terminal) {
    return [
      {
        id: TENROUTER_AUTH_METHOD_ID,
        name: '10Router API key',
        type: 'terminal',
        // Zed appends these arguments to the original ACP launch command.
        args: ['--no-acp', '--no-experimental-acp'],
        env: { QWEN_ACP_TERMINAL_AUTH: '1' },
      },
    ];
  }
  return [
    {
      id: TENROUTER_AUTH_METHOD_ID,
      name: '10Router API key',
      description:
        'Requires setting the `TENROUTER_API_KEY` environment variable',
    },
  ];
}

export function pickAuthMethodsForAuthRequired(
  _selectedType?: string,
  enforcedType?: string,
  terminal = false,
): AuthMethod[] {
  if (enforcedType && enforcedType !== AuthType.USE_ANTHROPIC) return [];
  return buildAuthMethods(terminal);
}
