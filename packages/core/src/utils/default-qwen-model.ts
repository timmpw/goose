/**
 * @license
 * Copyright 2025 Google LLC
 * Copyright 2026 Qwen Team
 * SPDX-License-Identifier: Apache-2.0
 */

// 10Router has no server-side default model alias: an unset model stays empty
// so it is reported as missing instead of being sent to the hub.
export const DEFAULT_QWEN_MODEL = '';
