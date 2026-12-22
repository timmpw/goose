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
  ownsModel: (model) => model.envKey === TENROUTER_ENV_KEY,
};
