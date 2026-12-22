/**
 * @license
 * Copyright 2026 Qwen Team
 * SPDX-License-Identifier: Apache-2.0
 */

import type { AvailableModel } from '@qwen-code/qwen-code-core';
import { AuthType } from '@qwen-code/qwen-code-core/utils/auth-type.js';

type ModelEntry = {
  model?: Pick<AvailableModel, 'authType' | 'isRuntimeModel'>;
};

const RETIRED_ACCOUNT_AUTH_TYPES: ReadonlySet<AuthType | undefined> = new Set([
  AuthType.QWEN_OAUTH,
  AuthType.QWEN_SUBSCRIPTION,
]);

export function filterModelEntriesForDisplay<T extends ModelEntry>(
  entries: readonly T[],
): T[] {
  return entries.filter(
    ({ model }) => !RETIRED_ACCOUNT_AUTH_TYPES.has(model?.authType),
  );
}

export function sortModelEntriesForDisplay<T extends ModelEntry>(
  entries: readonly T[],
): T[] {
  return [...entries];
}
