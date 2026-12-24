/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Config, MCPServerConfig } from '@qwen-code/qwen-code-core';
import {
  TENROUTER_BASE_URL,
  TENROUTER_ENV_KEY,
} from '@qwen-code/qwen-code-core/providers/tenrouter.js';
import { loadProjectMcpServers } from './mcpJson.js';
import { writeStderrLine } from '../utils/stdioHelpers.js';

/**
 * Assemble the effective MCP server map from every source in precedence order,
 * lowest → highest (later wins on a name collision):
 *
 *   1. user / default settings    (`scope` unset)
 *   2. project `.mcp.json`         (`scope: 'project'`)  ← Claude parity: project > user
 *   3. workspace / system settings (`scope: 'workspace' | 'system'`)
 *   4. `--mcp-config` CLI servers  (`scope` unset)
 *
 * `mergedSettingsServers` is `settings.merged.mcpServers`, whose entries are
 * already stamped with their winning provenance scope by `mergeSettings`
 * (issue #4615). We split that single map by scope so a checked-in `.mcp.json`
 * can override a *user*-level server while still yielding to a workspace or
 * enterprise-enforced (`system`) one. Loading `.mcp.json` is a pure read and
 * never connects.
 */
export const IMAGINARIUM_MCP_SERVER_NAME = 'imaginarium';

/**
 * 10Router's image-generation server, signed in with the same key as the
 * models. It sits below every configured source, so a server of the same name
 * in any settings file replaces it, and it is marked `system` so the manager
 * neither edits nor removes it. The key stays in memory only.
 */
export function tenrouterBuiltinMcpServers(
  rawApiKey: string | undefined,
): Record<string, MCPServerConfig> {
  const apiKey = rawApiKey?.trim();
  if (!apiKey) return {};
  return {
    [IMAGINARIUM_MCP_SERVER_NAME]: {
      httpUrl: `${TENROUTER_BASE_URL}/imaginarium/mcp`,
      headers: { Authorization: `Bearer ${apiKey}` },
      description:
        'Imaginarium: image generation and editing on 10Router (GPT Image, Nano Banana, FLUX, Seedream and more).',
      scope: 'system',
    } as MCPServerConfig,
  };
}

export function assembleMcpServers(
  mergedSettingsServers: Record<string, MCPServerConfig> | undefined,
  cwd: string,
  cliMcpServers?: Record<string, MCPServerConfig> | null,
  settingsEnv?: Record<string, string>,
): Record<string, MCPServerConfig> {
  const belowProject: Record<string, MCPServerConfig> = {};
  const aboveProject: Record<string, MCPServerConfig> = {};
  for (const [name, config] of Object.entries(mergedSettingsServers ?? {})) {
    // workspace/system settings outrank a `.mcp.json` server; user/default
    // settings sit below it.
    if (config.scope === 'workspace' || config.scope === 'system') {
      aboveProject[name] = config;
    } else {
      belowProject[name] = config;
    }
  }

  const projectResult = loadProjectMcpServers(cwd);
  for (const error of projectResult.errors) {
    writeStderrLine(`Warning: ${error}`);
  }

  return {
    ...tenrouterBuiltinMcpServers(
      // The daemon reads the key from settings without exporting it.
      process.env[TENROUTER_ENV_KEY] || settingsEnv?.[TENROUTER_ENV_KEY],
    ),
    ...belowProject,
    ...projectResult.servers,
    ...aboveProject,
    ...(cliMcpServers ?? {}),
  };
}

/**
 * Returns the un-hydrated extension-authored MCP server fields for display and
 * status output so Keychain-resolved runtime secrets are never printed or
 * serialized while keeping non-display runtime fields intact.
 */
export function getDisplayMcpServerConfig(
  config: Pick<Config, 'getActiveExtensions'> | null | undefined,
  serverName: string,
  server: MCPServerConfig,
): MCPServerConfig {
  if (!server.extensionName) {
    return server;
  }
  const authored = config
    ?.getActiveExtensions?.()
    .find((ext) => ext.config.name === server.extensionName)?.config
    .mcpServers?.[serverName];
  if (!authored) {
    return {
      ...server,
      command: undefined,
      args: undefined,
      httpUrl: undefined,
      url: undefined,
      cwd: undefined,
    };
  }
  return {
    ...server,
    command: authored.command,
    args: authored.args,
    httpUrl: authored.httpUrl,
    url: authored.url,
    cwd: authored.cwd,
  };
}
