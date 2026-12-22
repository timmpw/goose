/**
 * @license
 * Copyright 2026 Qwen Team
 * SPDX-License-Identifier: Apache-2.0
 */

// Provider registry. GitHub is the only review platform; the reader is
// resolved through this seam so subcommands stay platform-agnostic.

import { githubReader } from './github.js';
import type { PlatformKind, ReviewPlatformReader } from './types.js';

/** A hint the caller already has about which platform the target lives on. */
export interface PlatformHint {
  /** A `--host` flag or a host discovered elsewhere. */
  host?: string;
  /** A git remote URL (e.g. the `--remote` under review). */
  remoteUrl?: string;
}

export function detectPlatformKind(_hint?: PlatformHint): PlatformKind {
  return 'github';
}

export function getPlatformReader(_hint?: PlatformHint): ReviewPlatformReader {
  return githubReader;
}
