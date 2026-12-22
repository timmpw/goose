/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import { getErrorMessage } from '../utils/errors.js';
import * as os from 'node:os';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as tar from 'tar';
import { createDebugLogger } from '../utils/debugLogger.js';
import {
  ExtensionUpdateState,
  type Extension,
  type ExtensionConfig,
  type ExtensionManager,
} from './extensionManager.js';
import { redactUrlCredentials } from './redaction.js';
import {
  convertCompatibleExtension,
  SUPPORTED_EXTENSION_MANIFESTS,
} from './extension-converter.js';
import {
  AGENT_PLUGIN_MANIFEST,
  getAgentPluginSchemaStatus,
} from './agent-plugins-v1/manifest.js';
import {
  MAX_ARCHIVE_EXPANDED_BYTES,
  assertDirectorySymlinksAreSafe,
  assertTarArchiveLinksAreSafe,
  type TarArchiveSafetyOptions,
} from './archive-safety.js';
import { extractZipArchive } from './zip-extraction.js';

const debugLogger = createDebugLogger('EXT_GITHUB');
const SUPPORTED_ARCHIVE_EXTENSIONS = ['.tar.gz', '.zip'] as const;

function getSupportedArchiveExtensionFromPathname(
  pathname: string,
): string | undefined {
  const normalizedPathname = pathname.toLowerCase();
  return SUPPORTED_ARCHIVE_EXTENSIONS.find((extension) =>
    normalizedPathname.endsWith(extension),
  );
}

function getSupportedArchiveExtension(url: string): string | undefined {
  let pathname: string;
  try {
    pathname = new URL(url).pathname.toLowerCase();
  } catch {
    return undefined;
  }
  return getSupportedArchiveExtensionFromPathname(pathname);
}

export function isSupportedArchivePath(source: string): boolean {
  return getSupportedArchiveExtensionFromPathname(source) !== undefined;
}

/**
 * Archive-shaped URL regardless of scheme.
 *
 * Single source of truth for "does this URL's pathname end in a supported
 * archive extension" — callers that need the scheme policy (HTTPS-only
 * downloads, insecure-scheme rejections) layer it on top of this instead of
 * re-deriving the pathname themselves, so a future change to how a URL's
 * pathname is derived (matrix parameters, percent-decoding, …) keeps every
 * consumer in sync automatically.
 */
export function isArchiveShapedUrl(source: string): boolean {
  return getSupportedArchiveExtension(source) !== undefined;
}

export function isSupportedArchiveUrl(source: string): boolean {
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(source);
  } catch {
    return false;
  }

  return (
    parsedUrl.protocol === 'https:' &&
    getSupportedArchiveExtension(source) !== undefined
  );
}

export function parseGitHubRepoForReleases(source: string): {
  owner: string;
  repo: string;
} {
  // Default to a github repo path, so `source` can be just an org/repo
  const parsedUrl = URL.parse(source, 'https://github.com');
  // The pathname should be "/owner/repo".
  const parts = parsedUrl?.pathname.substring(1).split('/');
  if (parts?.length !== 2 || parsedUrl?.host !== 'github.com') {
    throw new Error(
      `Invalid GitHub repository source: ${redactUrlCredentials(source)}. Expected "owner/repo" or a github repo uri.`,
    );
  }
  const owner = parts[0];
  // Strip a trailing `.git` suffix (from clone-style URLs like `owner/repo.git`)
  // only. An unanchored replace would mangle repo names that merely contain
  // `.git`, e.g. GitHub Pages repos named `<user>.github.io`.
  const repo = parts[1].replace(/\.git$/, '');

  if (owner.toLowerCase().startsWith('git@github.com:')) {
    throw new Error(
      `GitHub release-based extensions are not supported for SSH. You must use an HTTPS URI with a personal access token to download releases from private repositories. You can set your personal access token in the GITHUB_TOKEN environment variable and install the extension via SSH.`,
    );
  }
  // SCP-style SSH remotes on non-GitHub hosts (e.g. `git@gitlab.com:org/repo.git`)
  // parse as relative paths against `https://github.com`, leaving `user@host:org`
  // in `owner`. Reject them instead of querying GitHub for a non-GitHub host.
  if (owner.includes(':') || owner.includes('@')) {
    throw new Error(
      `Invalid GitHub repository source: ${redactUrlCredentials(source)}. Expected "owner/repo" or a github repo uri.`,
    );
  }

  return { owner, repo };
}

export async function checkForExtensionUpdate(
  extension: Extension,
  extensionManager: ExtensionManager,
  signal?: AbortSignal,
): Promise<ExtensionUpdateState> {
  signal?.throwIfAborted();
  const installMetadata = extension.installMetadata;
  if (extension.versionSlot && installMetadata?.type !== 'link') {
    return ExtensionUpdateState.NOT_UPDATABLE;
  }
  if (installMetadata?.type === 'local') {
    if (installMetadata.source.startsWith('upload:')) {
      return ExtensionUpdateState.NOT_UPDATABLE;
    }
    let latestConfig: ExtensionConfig | undefined;
    let tempDir: string | undefined;
    let convertedDir: string | undefined;
    try {
      let extensionDir = installMetadata.source;
      if (isSupportedArchivePath(installMetadata.source)) {
        tempDir = await fs.promises.mkdtemp(
          path.join(os.tmpdir(), 'extension-archive-update-'),
        );
        signal?.throwIfAborted();
        await extractArchiveFile(installMetadata.source, tempDir, signal);
        signal?.throwIfAborted();
        extensionDir = tempDir;
      }
      if (tempDir !== undefined || installMetadata.originSource === 'Qoder') {
        const sourceBeforeConversion = extensionDir;
        const converted = await convertCompatibleExtension(
          sourceBeforeConversion,
          installMetadata.pluginName,
          installMetadata.networkPolicy,
          signal,
        );
        extensionDir = converted.extensionDir;
        if (extensionDir !== sourceBeforeConversion) {
          convertedDir = extensionDir;
        }
      }
      signal?.throwIfAborted();
      latestConfig = extensionManager.loadExtensionConfig({
        extensionDir,
      });
    } catch (e) {
      signal?.throwIfAborted();
      debugLogger.error(
        `Failed to check for update for local extension "${extension.name}". Could not load extension from source path: ${redactUrlCredentials(installMetadata.source)}. Error: ${redactUrlCredentials(getErrorMessage(e))}`,
      );
      return ExtensionUpdateState.NOT_UPDATABLE;
    } finally {
      if (tempDir) {
        await fs.promises.rm(tempDir, { recursive: true, force: true });
      }
      if (convertedDir) {
        await fs.promises.rm(convertedDir, { recursive: true, force: true });
      }
    }

    if (!latestConfig) {
      debugLogger.error(
        `Failed to check for update for local extension "${extension.name}". Could not load extension from source path: ${redactUrlCredentials(installMetadata.source)}`,
      );
      return ExtensionUpdateState.NOT_UPDATABLE;
    }
    if (latestConfig.version !== extension.version) {
      return ExtensionUpdateState.UPDATE_AVAILABLE;
    }
    return ExtensionUpdateState.UP_TO_DATE;
  }
  return ExtensionUpdateState.NOT_UPDATABLE;
}

export async function extractArchiveFile(
  archivePath: string,
  destination: string,
  signal?: AbortSignal,
  options: TarArchiveSafetyOptions = {},
): Promise<void> {
  signal?.throwIfAborted();
  if (!isSupportedArchivePath(archivePath)) {
    throw new Error(
      `Unsupported archive file for extension install: ${redactUrlCredentials(archivePath)}`,
    );
  }
  try {
    await extractFile(archivePath, destination, signal, options);
    signal?.throwIfAborted();
    await flattenSingleExtensionDirectory(destination, archivePath);
    signal?.throwIfAborted();
    if (options.allowContainedSymlinks === true) {
      await assertDirectorySymlinksAreSafe(destination, signal, {
        maxExpandedBytes:
          options.enforceResourceLimits === true
            ? MAX_ARCHIVE_EXPANDED_BYTES
            : undefined,
        excludePath: archivePath,
      });
    }
  } catch (error) {
    signal?.throwIfAborted();
    throw new Error(
      'Extension archive could not be extracted. Make sure it is a valid ' +
        `.zip or .tar.gz file. ${getErrorMessage(error)}`,
    );
  }
  signal?.throwIfAborted();
  assertExtractedArchiveContainsExtensionSource(destination);
}

export async function extractFile(
  file: string,
  dest: string,
  signal?: AbortSignal,
  options: TarArchiveSafetyOptions = {},
): Promise<void> {
  signal?.throwIfAborted();
  if (file.endsWith('.tar.gz')) {
    await assertTarArchiveLinksAreSafe(file, signal, options);
    signal?.throwIfAborted();
    // tar 8 exposes no `signal` option, and on this tar.x path destroying the
    // input stream while the gzip codec is draining makes tar enqueue on an
    // already-closed ReadableStream controller (an uncaught ERR_INVALID_STATE
    // that kills the process). Cancel through `onEntry` instead: tar awaits it
    // before each entry, and throwing there rejects without destroying the
    // gzip input.
    await tar.x({
      file,
      cwd: dest,
      // The opt-in fallback intentionally treats every tar warning as a
      // failure; see docs/design/safe-archive-symlinks.md.
      strict: options.allowContainedSymlinks === true,
      onEntry: () => signal?.throwIfAborted(),
    });
  } else if (file.endsWith('.zip')) {
    await extractZipArchive(file, dest, signal, options);
  } else {
    throw new Error(`Unsupported file extension for extraction: ${file}`);
  }
  signal?.throwIfAborted();
}

async function flattenSingleExtensionDirectory(
  destination: string,
  archivePath: string,
) {
  // GitHub source archives and many uploaded archives wrap content in a single
  // top-level directory. Flatten only when that directory looks like a valid
  // extension root or a compatible source that can be converted later.
  const archiveNameToIgnore = getContainedArchiveName(destination, archivePath);
  const entries = (
    await fs.promises.readdir(destination, {
      withFileTypes: true,
    })
  ).filter((entry) => entry.name !== archiveNameToIgnore);
  if (hasSupportedExtensionSourceManifest(destination)) {
    return;
  }
  if (entries.length > 2) {
    return;
  }

  const lonelyDir = entries.find((entry) => entry.isDirectory());
  if (!lonelyDir) {
    return;
  }

  const rootPath = path.join(destination, lonelyDir.name);
  if (!hasSupportedExtensionSourceManifest(rootPath)) {
    return;
  }

  const extractedDirFiles = await fs.promises.readdir(rootPath);
  for (const file of extractedDirFiles) {
    const destinationPath = path.join(destination, file);
    if (fs.existsSync(destinationPath)) {
      throw new Error(
        `Extension archive cannot be flattened because "${file}" exists at both the archive root and inside "${lonelyDir.name}".`,
      );
    }
  }
  for (const file of extractedDirFiles) {
    const destinationPath = path.join(destination, file);
    await fs.promises.rename(path.join(rootPath, file), destinationPath);
  }
  await fs.promises.rmdir(rootPath);
}

function getSupportedManifestList(): string {
  return [
    ...SUPPORTED_EXTENSION_MANIFESTS,
    `${AGENT_PLUGIN_MANIFEST} (Agent Plugins)`,
  ].join(', ');
}

function hasSupportedExtensionSourceManifest(rootPath: string): boolean {
  return (
    getAgentPluginSchemaStatus(rootPath) !== 'unrelated' ||
    SUPPORTED_EXTENSION_MANIFESTS.some((manifestPath) =>
      fs.existsSync(path.join(rootPath, manifestPath)),
    )
  );
}

function assertExtractedArchiveContainsExtensionSource(
  destination: string,
): void {
  if (hasSupportedExtensionSourceManifest(destination)) {
    return;
  }

  throw new Error(
    'Extension archive is missing a supported extension manifest. ' +
      `Expected one of: ${getSupportedManifestList()} at the archive root, ` +
      'or inside a single top-level extension directory.',
  );
}

function getContainedArchiveName(
  destination: string,
  archivePath: string,
): string | undefined {
  const resolvedDestination = path.resolve(destination);
  const resolvedArchivePath = path.resolve(archivePath);
  if (path.dirname(resolvedArchivePath) === resolvedDestination) {
    return path.basename(resolvedArchivePath);
  }
  return undefined;
}
