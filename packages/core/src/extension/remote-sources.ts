/**
 * @license
 * Copyright 2025 Qwen Team
 * SPDX-License-Identifier: Apache-2.0
 */

import { redactUrlCredentials } from './redaction.js';

export const REMOTE_EXTENSION_SOURCES_DISABLED_MESSAGE =
  'remote extension sources are disabled in 10Router';

export class RemoteExtensionSourcesDisabledError extends Error {
  constructor(source?: string) {
    super(
      source
        ? `${REMOTE_EXTENSION_SOURCES_DISABLED_MESSAGE}: ${redactUrlCredentials(source)}`
        : REMOTE_EXTENSION_SOURCES_DISABLED_MESSAGE,
    );
    this.name = 'RemoteExtensionSourcesDisabledError';
  }
}

export function remoteExtensionSourcesDisabled(
  source?: string,
): RemoteExtensionSourcesDisabledError {
  return new RemoteExtensionSourcesDisabledError(source);
}

export function isRemoteExtensionSourcesDisabledError(
  error: unknown,
): error is RemoteExtensionSourcesDisabledError {
  return error instanceof RemoteExtensionSourcesDisabledError;
}
