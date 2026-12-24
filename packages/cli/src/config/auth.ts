/**
 * @license
 * Copyright 2025 Qwen Team
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Config } from '@qwen-code/qwen-code-core';
import { TENROUTER_ENV_KEY } from '@qwen-code/qwen-code-core/providers/tenrouter.js';
import { AuthType } from '@qwen-code/qwen-code-core/utils/auth-type.js';
import { loadEnvironment, loadSettings, type Settings } from './settings.js';
import { t } from '../i18n/index.js';

/**
 * Whether a 10Router API key can be resolved: from the process environment,
 * the settings `env` block, or the key already resolved into the live
 * generation config.
 */
export function hasTenrouterApiKey(
  settings: Settings,
  config?: Config,
): boolean {
  if (process.env[TENROUTER_ENV_KEY]?.trim()) return true;
  const settingsEnvValue = (
    settings.env as Record<string, unknown> | undefined
  )?.[TENROUTER_ENV_KEY];
  if (typeof settingsEnvValue === 'string' && settingsEnvValue.trim()) {
    return true;
  }
  return Boolean(config?.getModelsConfig().getGenerationConfig()?.apiKey);
}

export function unsupportedAuthTypeMessage(authType: string): string {
  return t(
    'Auth type "{{authType}}" is not supported in 10Router. Use your 10Router API key (TENROUTER_API_KEY).',
    { authType },
  );
}

export function missingTenrouterKeyMessage(): string {
  return t(
    '{{envKey}} not found. Run /auth to enter your 10Router API key, or set the {{envKey}} environment variable.',
    { envKey: TENROUTER_ENV_KEY },
  );
}

/**
 * The protocols the hub speaks with a TENROUTER_API_KEY: Anthropic Messages
 * for Claude and GLM, OpenAI Responses for GPT (saved as `openai` with
 * `wireApi: 'responses'`).
 */
export function isTenrouterAuthType(authType: string): boolean {
  return (
    authType === AuthType.USE_ANTHROPIC ||
    authType === AuthType.USE_OPENAI ||
    authType === AuthType.USE_OPENAI_RESPONSES
  );
}

/**
 * Validate that the required credentials exist for the given auth method.
 */
export function validateAuthMethod(
  authMethod: string,
  config?: Config,
): string | null {
  const settings = loadSettings(process.cwd(), false);
  loadEnvironment(settings.merged);

  if (!isTenrouterAuthType(authMethod)) {
    return unsupportedAuthTypeMessage(authMethod);
  }
  if (!hasTenrouterApiKey(settings.merged, config)) {
    return missingTenrouterKeyMessage();
  }
  return null;
}
