/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ExtensionConfig } from './extensionManager.js';
import type { ExtensionInstallMetadata } from '../config/config.js';
import type { ClaudeMarketplaceConfig } from './claude-converter.js';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { stat } from 'node:fs/promises';
import { isNpmPackage } from './npm.js';
import { redactUrlCredentials } from './redaction.js';
import { remoteExtensionSourcesDisabled } from './remote-sources.js';

export interface MarketplaceInstallOptions {
  marketplaceUrl: string;
  pluginName: string;
  tempDir: string;
  requestConsent: (consent: string) => Promise<boolean>;
}

export interface MarketplaceInstallResult {
  config: ExtensionConfig;
  sourcePath: string;
  installMetadata: ExtensionInstallMetadata;
}

/**
 * Parse the install source string into repo and optional pluginName.
 * Format: <repo>:<pluginName> where pluginName is optional
 * The colon separator is only treated as a pluginName delimiter when:
 * - It's not part of a URL scheme (http://, https://, git@, sso://)
 * - It appears after the repo portion
 */
function parseSourceAndPluginName(source: string): {
  repo: string;
  pluginName?: string;
} {
  // Check if source contains a colon that could be a pluginName separator
  // We need to handle URL schemes that contain colons
  const urlSchemes = ['http://', 'https://', 'git@', 'sso://'];
  // URL schemes are case-insensitive, so match against a lowercased copy while
  // slicing from the original. Offsets stay valid because casing never changes length.
  const lowerSource = source.toLowerCase();

  let repoEndIndex = source.length;
  let hasPluginName = false;

  // For URLs, find the last colon after the scheme
  for (const scheme of urlSchemes) {
    if (lowerSource.startsWith(scheme)) {
      const afterScheme = source.substring(scheme.length);
      const lastColonIndex = afterScheme.lastIndexOf(':');
      if (lastColonIndex !== -1) {
        // Check if what follows the colon looks like a pluginName (not a port number or path)
        const potentialPluginName = afterScheme.substring(lastColonIndex + 1);
        // Plugin name should not contain '/' and should not be a number (port)
        if (
          potentialPluginName &&
          !potentialPluginName.includes('/') &&
          !/^\d+/.test(potentialPluginName)
        ) {
          repoEndIndex = scheme.length + lastColonIndex;
          hasPluginName = true;
        }
      }
      break;
    }
  }

  // For non-URL sources (local paths or owner/repo format)
  if (
    repoEndIndex === source.length &&
    !urlSchemes.some((s) => lowerSource.startsWith(s))
  ) {
    const lastColonIndex = source.lastIndexOf(':');
    // On Windows, avoid treating drive letter as pluginName separator (e.g., C:\path)
    if (lastColonIndex > 1) {
      repoEndIndex = lastColonIndex;
      hasPluginName = true;
    }
  }

  if (hasPluginName) {
    return {
      repo: source.substring(0, repoEndIndex),
      pluginName: source.substring(repoEndIndex + 1),
    };
  }

  return { repo: source };
}

/**
 * Check if a string matches the owner/repo format (e.g., "anthropics/skills")
 */
function isOwnerRepoFormat(source: string): boolean {
  // owner/repo format: word/word, no slashes before, no protocol
  const ownerRepoRegex = /^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/;
  return ownerRepoRegex.test(source);
}

/**
 * Check if source is a git URL
 */
function isGitUrl(source: string): boolean {
  // URL schemes are case-insensitive (e.g. HTTPS://...), so compare lowercased.
  const lower = source.toLowerCase();
  return (
    lower.startsWith('http://') ||
    lower.startsWith('https://') ||
    lower.startsWith('git@') ||
    lower.startsWith('sso://')
  );
}

/**
 * Read marketplace config from local path
 */
async function readLocalMarketplaceConfig(
  localPath: string,
): Promise<ClaudeMarketplaceConfig | null> {
  const marketplaceConfigPath = path.join(
    localPath,
    '.claude-plugin',
    'marketplace.json',
  );
  try {
    const content = await fs.promises.readFile(marketplaceConfigPath, 'utf-8');
    return JSON.parse(content) as ClaudeMarketplaceConfig;
  } catch {
    return null;
  }
}

export async function resolveExistingLocalExtensionSource(
  source: string,
  cwd?: string,
): Promise<string> {
  if (cwd === undefined) return source;
  const candidate = path.resolve(cwd, source);
  try {
    await stat(candidate);
    return candidate;
  } catch {
    return source;
  }
}

/**
 * Loads a Claude-format marketplace config (`.claude-plugin/marketplace.json`)
 * from any supported source string, without installing anything. Used by the
 * marketplace registry / Discover view to enumerate installable plugins.
 *
 * Supported sources:
 * - Local directory containing `.claude-plugin/marketplace.json`
 * - Local path directly to a `marketplace.json` file
 *
 * Remote sources (URLs, git remotes, `owner/repo`) are rejected. Returns
 * `null` when no marketplace config can be resolved.
 */
export async function loadMarketplaceConfigFromSource(
  source: string,
  _networkPolicy?: ExtensionInstallMetadata['networkPolicy'],
  cwd?: string,
): Promise<ClaudeMarketplaceConfig | null> {
  const trimmed = source.trim();
  const localSource = cwd === undefined ? trimmed : path.resolve(cwd, trimmed);

  try {
    const stats = await stat(localSource);
    if (stats.isDirectory()) {
      return await readLocalMarketplaceConfig(localSource);
    }
    if (stats.isFile()) {
      try {
        const content = await fs.promises.readFile(localSource, 'utf-8');
        return JSON.parse(content) as ClaudeMarketplaceConfig;
      } catch {
        return null;
      }
    }
  } catch {
    // Not a local path; continue.
  }

  if (isGitUrl(trimmed) || isOwnerRepoFormat(trimmed)) {
    throw remoteExtensionSourcesDisabled(trimmed);
  }

  return null;
}

export async function parseInstallSource(
  source: string,
  options: {
    networkPolicy?: ExtensionInstallMetadata['networkPolicy'];
    cwd?: string;
  } = {},
): Promise<ExtensionInstallMetadata> {
  const { repo, pluginName } = parseSourceAndPluginName(source);
  const localRepo =
    options.cwd === undefined ? repo : path.resolve(options.cwd, repo);

  let isLocalPath = false;
  try {
    await stat(localRepo);
    isLocalPath = true;
  } catch {
    // Not an existing local path.
  }

  if (!isLocalPath) {
    if (isGitUrl(repo) || isNpmPackage(repo) || isOwnerRepoFormat(repo)) {
      throw remoteExtensionSourcesDisabled(repo);
    }
    throw new Error(`Install source not found: ${redactUrlCredentials(repo)}`);
  }

  const installMetadata: ExtensionInstallMetadata = {
    source: localRepo,
    type: 'local',
    pluginName,
  };

  const marketplaceConfig = await readLocalMarketplaceConfig(localRepo);
  if (marketplaceConfig) {
    installMetadata.marketplaceConfig = marketplaceConfig;
    installMetadata.originSource = 'Claude';
  }

  if (options.networkPolicy) {
    installMetadata.networkPolicy = options.networkPolicy;
  }

  return installMetadata;
}
