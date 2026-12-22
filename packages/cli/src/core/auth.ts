/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Config } from '@qwen-code/qwen-code-core';
import type { AuthType } from '@qwen-code/qwen-code-core/utils/auth-type.js';
import { getErrorMessage } from '@qwen-code/qwen-code-core/utils/errors.js';
import { logAuth } from '@qwen-code/qwen-code-core/telemetry/loggers.js';
import { AuthEvent } from '@qwen-code/qwen-code-core/telemetry/types.js';

/**
 * Handles the initial authentication flow.
 * @param config The application config.
 * @param authType The selected auth type.
 * @returns An error message if authentication fails, otherwise null.
 */
export async function performInitialAuth(
  config: Config,
  authType: AuthType | undefined,
): Promise<string | null> {
  if (!authType) {
    return null;
  }

  try {
    await config.refreshAuth(authType, true);
    logAuth(config, new AuthEvent(authType, 'auto', 'success'));
  } catch (e) {
    const errorMessage = `Failed to login. Message: ${getErrorMessage(e)}`;
    logAuth(config, new AuthEvent(authType, 'auto', 'error', errorMessage));
    return errorMessage;
  }

  return null;
}
