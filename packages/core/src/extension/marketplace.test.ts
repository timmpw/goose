/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  parseInstallSource,
  loadMarketplaceConfigFromSource,
} from './marketplace.js';
import {
  REMOTE_EXTENSION_SOURCES_DISABLED_MESSAGE,
  RemoteExtensionSourcesDisabledError,
} from './remote-sources.js';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';

vi.mock('node:fs/promises', () => ({
  stat: vi.fn(),
}));

vi.mock('node:fs', () => ({
  promises: {
    readFile: vi.fn(),
  },
}));

const marketplace = (name: string, owner = 'Owner', plugin = 'p1') => ({
  name,
  owner: { name: owner },
  plugins: [{ name: plugin }],
});

const statMissing = () =>
  vi.mocked(fs.stat).mockRejectedValueOnce(new Error('ENOENT'));

const REMOTE_SOURCES = [
  'owner/repo',
  'owner/repo:plugin',
  'https://github.com/owner/repo',
  'HTTPS://github.com/owner/repo.git:plugin',
  'http://example.com/repo.git',
  'https://example.com/extension.zip',
  'http://example.com/extension.tar.gz',
  'git@github.com:owner/repo.git',
  'sso://example/repo',
  'some-package',
  'some-package@1.2.0',
  '@scope/pkg@latest',
];

describe('parseInstallSource', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each(REMOTE_SOURCES)('rejects remote source %s', async (source) => {
    statMissing();
    const error = await parseInstallSource(source).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(RemoteExtensionSourcesDisabledError);
    expect((error as Error).message).toContain(
      REMOTE_EXTENSION_SOURCES_DISABLED_MESSAGE,
    );
  });

  it('redacts credentials in the remote-source error', async () => {
    statMissing();
    const error = await parseInstallSource(
      'https://user:secret@example.com/repo.git',
    ).catch((e: unknown) => e);
    expect((error as Error).message).toContain(
      REMOTE_EXTENSION_SOURCES_DISABLED_MESSAGE,
    );
    expect((error as Error).message).not.toContain('secret');
  });

  describe('local path parsing', () => {
    async function expectLocal(
      input: string,
      expected: { source: string; pluginName?: string },
    ) {
      vi.mocked(fs.stat).mockResolvedValueOnce({} as never);
      const result = await parseInstallSource(input);
      expect(result.type).toBe('local');
      expect(result.source).toBe(expected.source);
      expect(result.pluginName).toBe(expected.pluginName);
      return result;
    }

    it.each([
      '../claude-code',
      './../claude-code',
      './my-extension',
      '/path/to/extension',
      'C:\\path\\to\\extension',
      'some-package',
      'owner/repo',
    ])('parses existing local path %s', async (source) => {
      await expectLocal(source, { source });
    });

    it('parses a local path with a plugin name', async () => {
      await expectLocal('/path/to/extension:my-plugin', {
        source: '/path/to/extension',
        pluginName: 'my-plugin',
      });
    });

    it('throws for a non-existent path that is not a known source format', async () => {
      statMissing();
      await expect(parseInstallSource('invalid package name')).rejects.toThrow(
        'Install source not found: invalid package name',
      );
    });

    it('detects a local marketplace config', async () => {
      vi.mocked(fs.stat).mockResolvedValueOnce({} as never);
      const config = marketplace('local-marketplace');
      const fileFs = await import('node:fs');
      vi.mocked(fileFs.promises.readFile).mockResolvedValueOnce(
        JSON.stringify(config),
      );

      const result = await parseInstallSource('/path/to/marketplace');

      expect(result.originSource).toBe('Claude');
      expect(result.marketplaceConfig).toEqual(config);
    });
  });

  describe('explicit local cwd', () => {
    it('uses the captured root for the stat, metadata source and marketplace read', async () => {
      const captured = path.resolve('/owned-captured');
      const local = path.join(captured, 'market');
      vi.mocked(fs.stat).mockResolvedValueOnce({} as never);
      const fileFs = await import('node:fs');
      vi.mocked(fileFs.promises.readFile).mockResolvedValueOnce(
        JSON.stringify(marketplace('captured', 'Owned', 'chosen')),
      );

      const parsed = await parseInstallSource('./market:chosen', {
        cwd: captured,
      });

      expect(fs.stat).toHaveBeenCalledWith(local);
      expect(fileFs.promises.readFile).toHaveBeenCalledWith(
        path.join(local, '.claude-plugin', 'marketplace.json'),
        'utf-8',
      );
      expect(parsed).toMatchObject({
        source: local,
        type: 'local',
        pluginName: 'chosen',
        marketplaceConfig: { name: 'captured' },
      });
    });

    it('does not fall back to an ambient relative file when the captured path is absent', async () => {
      const captured = path.resolve('/owned-captured');
      vi.mocked(fs.stat).mockRejectedValueOnce(new Error('ENOENT'));
      const fileFs = await import('node:fs');
      const before = vi.mocked(fileFs.promises.readFile).mock.calls.length;

      await expect(
        parseInstallSource('./missing/market', { cwd: captured }),
      ).rejects.toThrow('Install source not found');

      expect(fs.stat).toHaveBeenCalledTimes(1);
      expect(fs.stat).toHaveBeenCalledWith(
        path.join(captured, 'missing', 'market'),
      );
      expect(fileFs.promises.readFile).toHaveBeenCalledTimes(before);
    });

    it('rejects remote syntax instead of resolving it against the cwd', async () => {
      statMissing();
      await expect(
        parseInstallSource('https://owned.invalid/repo.git:chosen', {
          cwd: path.resolve('/owned-captured'),
        }),
      ).rejects.toBeInstanceOf(RemoteExtensionSourcesDisabledError);
    });
  });
});

describe('loadMarketplaceConfigFromSource', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('reads a marketplace config from a local directory', async () => {
    const config = marketplace('local');
    vi.mocked(fs.stat).mockResolvedValueOnce({
      isDirectory: () => true,
      isFile: () => false,
    } as never);
    const fileFs = await import('node:fs');
    vi.mocked(fileFs.promises.readFile).mockResolvedValueOnce(
      JSON.stringify(config),
    );

    await expect(
      loadMarketplaceConfigFromSource('/local/market'),
    ).resolves.toEqual(config);
  });

  it.each([
    'owner/repo',
    'https://github.com/owner/repo',
    'http://example.com/marketplace.json',
    'git@github.com:owner/repo.git',
    'sso://example/repo',
  ])('rejects remote marketplace source %s', async (source) => {
    statMissing();
    await expect(
      loadMarketplaceConfigFromSource(source),
    ).rejects.toBeInstanceOf(RemoteExtensionSourcesDisabledError);
  });

  it('returns null for an unknown non-local source', async () => {
    statMissing();
    await expect(
      loadMarketplaceConfigFromSource('not a source'),
    ).resolves.toBeNull();
  });
});
