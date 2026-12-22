/**
 * @license
 * Copyright 2026 Qwen Team
 * SPDX-License-Identifier: Apache-2.0
 */

import { setServeHost, type ServeHost } from '@qwen-code/serve/host.js';
import { getPackageJson } from './utils/package.js';
import { getCliVersion } from './utils/version.js';

export const cliServeHost: ServeHost = {
  getVersion: getCliVersion,
  getDefaultSandboxImage: async () =>
    (await getPackageJson())?.config?.sandboxImageUri,
  loadExtensionManagerFactory: async () =>
    (await import('./commands/extensions/utils.js')).getExtensionManager,
};

export function installCliServeHost(): void {
  setServeHost(cliServeHost);
}
