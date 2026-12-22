/**
 * @license
 * Copyright 2026 Qwen
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  DaemonLiveSetupStatus,
  DaemonLiveSetupUpdate,
} from '@qwen-code/sdk';

export interface UseLiveVoiceSetupResult {
  supported: boolean;
  status: DaemonLiveSetupStatus | undefined;
  loading: boolean;
  mutating: boolean;
  error: Error | undefined;
  refresh: () => Promise<void>;
  update: (update: DaemonLiveSetupUpdate) => Promise<void>;
  retryInstall: () => Promise<void>;
  launchHost: () => Promise<void>;
}

const noop = async (): Promise<void> => {};

const UNSUPPORTED: UseLiveVoiceSetupResult = {
  supported: false,
  status: undefined,
  loading: false,
  mutating: false,
  error: undefined,
  refresh: noop,
  update: noop,
  retryInstall: noop,
  launchHost: noop,
};

// Live Voice is not part of this build; the setup surface is always
// unsupported and never talks to the daemon.
export function useLiveVoiceSetup(
  _supported: boolean,
  _active = true,
  _translate?: (key: string) => string,
): UseLiveVoiceSetupResult {
  return UNSUPPORTED;
}
