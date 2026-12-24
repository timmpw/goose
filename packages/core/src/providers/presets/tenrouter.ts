/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

import { AuthType } from '../../core/contentGenerator.js';
import type { ProviderConfig } from '../types.js';
import {
  isTenrouterApiKeyFormat,
  TENROUTER_BASE_URL,
  TENROUTER_ENV_KEY,
  TENROUTER_GPT_PROVIDER_ID,
  TENROUTER_OPENAI_BASE_URL,
  TENROUTER_PROVIDER_ID,
} from '../tenrouter.js';

export const tenrouterProvider: ProviderConfig = {
  id: TENROUTER_PROVIDER_ID,
  label: '10Router',
  description: 'Sign in with your 10Router API key',
  protocol: AuthType.USE_ANTHROPIC,
  baseUrl: TENROUTER_BASE_URL,
  envKey: TENROUTER_ENV_KEY,
  modelsEditable: false,
  supportsModelDiscovery: true,
  modelNamePrefix: '10Router',
  apiKeyPlaceholder: '10r_...',
  validateApiKey: (key) =>
    isTenrouterApiKeyFormat(key)
      ? null
      : '10Router API keys start with "10r_" followed by at least 16 characters.',
  ownsModel: (model) =>
    model.envKey === TENROUTER_ENV_KEY &&
    model.baseUrl !== TENROUTER_OPENAI_BASE_URL,
};

// GPT on the hub speaks only the OpenAI Responses API, so its models live
// under a second provider on the same key; the key form installs both.
export const tenrouterGptProvider: ProviderConfig = {
  id: TENROUTER_GPT_PROVIDER_ID,
  label: '10Router GPT',
  description: 'GPT models through your 10Router API key',
  protocol: AuthType.USE_OPENAI_RESPONSES,
  baseUrl: TENROUTER_OPENAI_BASE_URL,
  envKey: TENROUTER_ENV_KEY,
  modelsEditable: false,
  modelNamePrefix: '10Router',
  apiKeyPlaceholder: '10r_...',
  validateApiKey: tenrouterProvider.validateApiKey,
  ownsModel: (model) =>
    model.envKey === TENROUTER_ENV_KEY &&
    model.baseUrl === TENROUTER_OPENAI_BASE_URL,
};
