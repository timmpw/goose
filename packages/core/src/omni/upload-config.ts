/**
 * @license
 * Copyright 2026 Qwen Team
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Config } from '../config/config.js';

export interface OmniUploadConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

export class OmniUploadConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OmniUploadConfigError';
  }
}

/** Omni media delivery has no upload channel in this build. */
export function getEffectiveOmniUploadConfig(
  _config: Config,
): OmniUploadConfig | undefined {
  return undefined;
}

export function requireEffectiveOmniUploadConfig(
  config: Config,
): OmniUploadConfig {
  const upload = getEffectiveOmniUploadConfig(config);
  if (!upload) {
    throw new OmniUploadConfigError(
      'Omni upload is not supported in 10Router.',
    );
  }
  return upload;
}
