/**
 * @license
 * Copyright 2026 Qwen Team
 * SPDX-License-Identifier: Apache-2.0
 */

// Types
export type {
  BaseUrlOption,
  ModelSpec,
  ProviderId,
  ProviderConfig,
  ProviderInstallPlan,
  ProviderInstallState,
  ProviderModelConfig,
  ProviderModelProvidersPatch,
  ProviderSettingsAdapter,
  ProviderSetupInputs,
} from './types.js';

// Provider config utilities
export {
  buildInstallPlan,
  buildProviderTemplate,
  computeModelListVersion,
  findExistingProviderModels,
  getModelsForProviderProtocol,
  getDefaultBaseUrlForProtocol,
  getDefaultModelIds,
  providerMatchesCredentials,
  PROVIDER_METADATA_NS,
  resolveBaseUrl,
  resolveMetadataKey,
  resolveOwnsModel,
  shouldShowStep,
} from './provider-config.js';

export { discoverProviderModels } from './model-discovery.js';

// Provider registry
export {
  ALL_PROVIDERS,
  findProviderByCredentials,
  findProviderById,
  getAllProviderBaseUrls,
  tenrouterGptProvider,
  tenrouterProvider,
} from './all-providers.js';

export {
  isTenrouterApiKeyFormat,
  pickDefaultModel,
  TENROUTER_API_KEY_PATTERN,
  TENROUTER_BASE_URL,
  TENROUTER_ENV_KEY,
  TENROUTER_GPT_PROVIDER_ID,
  TENROUTER_HOST,
  TENROUTER_OPENAI_BASE_URL,
  TENROUTER_PROVIDER_ID,
  validateTenrouterKey,
  type TenrouterKeyValidationResult,
  type ValidateTenrouterKeyOptions,
} from './tenrouter.js';

// Install logic
export {
  applyProviderInstallPlan,
  ProviderInstallError,
  type ApplyProviderInstallPlanOptions,
  type ApplyProviderInstallPlanResult,
} from './install.js';

export { preserveModelProviderPlaceholders } from './model-config-serialization.js';
