/**
 * @license
 * Copyright 2026 Qwen Team
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  ManagedGitlabAdapter,
  createManagedGitlabDeps,
} from '@qwen-code/channel-gitlab';
import { loadSettings } from '../../config/settings.js';
import { getPlugin } from './channel-registry.js';
import {
  createManagedChannelDispatcherCommand,
  type ManagedChannelCommandSpec,
  type ManagedChannelExtensionAdapterSpec,
} from './managed-channel-command.js';
import { managedEmailSpec } from './managed-email.js';
import { managedGithubSpec } from './managed-github.js';
import { createScopedProxyFetch, resolveProxyUrl } from './proxy.js';
import type { ParsedChannel } from './runtime.js';

const managedGitlabSpec: ManagedChannelCommandSpec = {
  command: 'managed-gitlab <name>',
  adapterType: 'gitlab',
  label: 'GitLab',
  nameDescribe: 'The configured GitLab channel to run on the managed path',
  cwdDescribe:
    'Local workspace for channel config resolution and managed state scoping',
  createAdapter: (channel, controlPlane, cwd) => {
    const settings = loadSettings(cwd);
    const proxy = resolveProxyUrl(
      undefined,
      settings.merged.proxy as string | undefined,
    );
    return new ManagedGitlabAdapter({
      name: channel.name,
      cwd: channel.config.cwd,
      config: channel.config,
      rawConfig: channel.rawConfig,
      controlPlane,
      deps: createManagedGitlabDeps(
        proxy
          ? {
              createFetch: async () => ({
                fetch: createScopedProxyFetch(proxy),
              }),
            }
          : undefined,
      ),
    });
  },
};

// Adding a platform to the managed path is one entry here: the dispatcher resolves
// the configured channel type against these specs, so no new per-platform command
// file is needed.
const specs: readonly ManagedChannelCommandSpec[] = [
  managedEmailSpec,
  managedGithubSpec,
  managedGitlabSpec,
];

async function resolveExtensionAdapter(
  channel: ParsedChannel,
): Promise<ManagedChannelExtensionAdapterSpec | undefined> {
  const channelType = channel.config['type'];
  if (typeof channelType !== 'string') return undefined;
  const plugin = await getPlugin(channelType);
  if (typeof plugin?.createManagedAdapter !== 'function') return undefined;
  return {
    label: plugin.displayName,
    createAdapter: (parsed, controlPlane, cwd) => {
      const settings = loadSettings(cwd);
      const proxy = resolveProxyUrl(
        undefined,
        settings.merged.proxy as string | undefined,
      );
      return plugin.createManagedAdapter!({
        name: parsed.name,
        cwd: parsed.config.cwd,
        config: parsed.config,
        rawConfig: parsed.rawConfig,
        controlPlane,
        proxy,
      });
    },
  };
}

export const managedChannelCommand = createManagedChannelDispatcherCommand(
  specs,
  { resolveExtensionAdapter },
);
