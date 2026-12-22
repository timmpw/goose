/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  Config,
  ProviderInstallPlan,
  ProviderSetupInputs,
  TenrouterKeyValidationResult,
} from '@qwen-code/qwen-code-core';
import {
  TENROUTER_BASE_URL,
  TENROUTER_HOST,
  tenrouterProvider,
} from '@qwen-code/qwen-code-core/providers/index.js';
import { applyProviderInstallPlan } from '@qwen-code/qwen-code-core/providers/install.js';
import {
  buildInstallPlan,
  getModelsForProviderProtocol,
} from '@qwen-code/qwen-code-core/providers/provider-config.js';
import type { LoadedSettings } from '../../config/settings.js';
import { createLoadedSettingsAdapter } from '../../config/loadedSettingsAdapter.js';
import { t } from '../../i18n/index.js';

type TenrouterValidationFailure = Extract<
  TenrouterKeyValidationResult,
  { ok: false }
>;

export function tenrouterValidationErrorMessage(
  failure: TenrouterValidationFailure,
): string {
  switch (failure.kind) {
    case 'invalid':
      return t('Invalid 10Router API key: {{message}}', {
        message: failure.message,
      });
    case 'network':
      return t("Can't reach {{host}}. Check your network and try again.", {
        host: TENROUTER_HOST,
      });
    case 'server':
      return failure.status
        ? t('10Router server error (HTTP {{status}}). Try again later.', {
            status: String(failure.status),
          })
        : t('10Router server error: {{message}}', {
            message: failure.message,
          });
    default:
      return failure.message;
  }
}

export function buildTenrouterSetupInputs(
  apiKey: string,
  models: string[],
  defaultModel: string | undefined,
): ProviderSetupInputs {
  const modelIds = defaultModel
    ? [defaultModel, ...models.filter((id) => id !== defaultModel)]
    : models;
  return {
    baseUrl: TENROUTER_BASE_URL,
    apiKey: apiKey.trim(),
    modelIds,
  };
}

export async function installTenrouterProvider(
  settings: LoadedSettings,
  config: Config,
  inputs: ProviderSetupInputs,
): Promise<ProviderInstallPlan> {
  const plan = buildInstallPlan(
    tenrouterProvider,
    inputs,
    getModelsForProviderProtocol(
      settings.merged.modelProviders,
      tenrouterProvider.protocol,
      settings.merged.providerProtocol,
    ),
    {
      authType: settings.merged.security?.auth?.selectedType,
      id: settings.merged.model?.name,
      baseUrl: settings.merged.model?.baseUrl,
    },
  );
  await applyProviderInstallPlan(plan, {
    settings: createLoadedSettingsAdapter(settings),
    reloadModelProviders: (mp) => config.reloadModelProvidersConfig(mp),
    syncAuthState: (authType, modelId, baseUrl) =>
      config.syncModelSelection(authType, modelId, baseUrl),
    refreshAuth: (authType) => config.refreshAuth(authType),
  });
  return plan;
}
