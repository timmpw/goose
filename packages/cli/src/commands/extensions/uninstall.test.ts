/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { handleUninstall, uninstallCommand } from './uninstall.js';
import { initializeI18n } from '../../i18n/index.js';
import yargs from 'yargs';

const mockRefreshCache = vi.hoisted(() => vi.fn());
const mockUninstallExtension = vi.hoisted(() =>
  vi.fn().mockResolvedValue({ warnings: [] }),
);
const mockUninstallExtensionById = vi.hoisted(() =>
  vi.fn().mockResolvedValue({ warnings: [] }),
);
const mockWriteStdoutLine = vi.hoisted(() => vi.fn());
const mockWriteStderrLine = vi.hoisted(() => vi.fn());
const mockLoadSettings = vi.hoisted(() => vi.fn());
const mockIsWorkspaceTrusted = vi.hoisted(() =>
  vi.fn<() => { isTrusted: boolean | undefined }>(() => ({ isTrusted: true })),
);
const extensionId = vi.hoisted(() => '23456789abcdef00'.repeat(4));
const primaryId = vi.hoisted(() => '1111111111111111'.repeat(4));
const defaultLoadedExtensions = vi.hoisted(() => [
  {
    id: primaryId,
    name: 'demo',
    version: '1.0.0',
    installMetadata: { source: 'https://example.com/demo-v1.zip' },
  },
  {
    id: extensionId,
    name: 'demo',
    version: '2.0.0',
    versionSlot: '2.0.0',
    installMetadata: { source: 'https://example.com/demo.zip' },
  },
  {
    id: 'a'.repeat(64),
    name: 'demo',
    version: '2.0.0',
    versionSlot: '2.0.0-aaaaaaaa',
    installMetadata: { source: 'https://example.com/demo.zip' },
  },
]);
const mockGetAllLoadedExtensions = vi.hoisted(() =>
  vi.fn(() => defaultLoadedExtensions),
);

vi.mock('@qwen-code/qwen-code-core/extension/extensionManager.js', () => ({
  ExtensionManager: vi.fn(() => ({
    refreshCache: mockRefreshCache,
    uninstallExtension: mockUninstallExtension,
    getAllLoadedExtensions: mockGetAllLoadedExtensions,
    uninstallExtensionById: mockUninstallExtensionById,
  })),
}));

vi.mock('@qwen-code/serve/support/utils/stdioHelpers.js', () => ({
  writeStdoutLine: mockWriteStdoutLine,
  writeStderrLine: mockWriteStderrLine,
}));

vi.mock('@qwen-code/settings/config/settings.js', () => ({
  loadSettings: mockLoadSettings,
}));

vi.mock('@qwen-code/settings/config/trustedFolders.js', () => ({
  isWorkspaceTrusted: mockIsWorkspaceTrusted,
}));

describe('extensions uninstall command', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('QWEN_CODE_LANG', 'en');
    mockRefreshCache.mockResolvedValue(undefined);
    mockUninstallExtension.mockResolvedValue({ warnings: [] });
    mockLoadSettings.mockReturnValue({ merged: {} });
    mockIsWorkspaceTrusted.mockReturnValue({ isTrusted: true });
    mockGetAllLoadedExtensions.mockReturnValue(defaultLoadedExtensions);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('should fail if no source is provided', () => {
    const validationParser = yargs([])
      .command(uninstallCommand)
      .fail(false)
      .locale('en');
    expect(() => validationParser.parse('uninstall')).toThrow(
      'Not enough non-option arguments: got 0, need at least 1',
    );
  });

  it('selects an exact slot when multiple slots share the same version', async () => {
    const parser = yargs([])
      .strict()
      .command(uninstallCommand)
      .fail(false)
      .locale('en');
    await parser.parseAsync('uninstall demo --slot 2.0.0');
    expect(mockUninstallExtensionById).toHaveBeenCalledWith(extensionId, false);
  });

  it('matches a source URL when uninstalling a specific version', async () => {
    await handleUninstall({
      name: 'https://example.com/demo.zip',
      slot: '2.0.0',
    });
    expect(mockUninstallExtensionById).toHaveBeenCalledWith(extensionId, false);
  });

  it('treats a source path as case-sensitive when matching --slot', async () => {
    const exit = vi
      .spyOn(process, 'exit')
      .mockImplementation(() => undefined as never);
    try {
      await handleUninstall({
        name: 'https://example.com/DEMO.zip',
        slot: '2.0.0',
      });
      expect(mockUninstallExtensionById).not.toHaveBeenCalled();
      expect(mockWriteStderrLine).toHaveBeenCalledWith(
        'Extension "https://example.com/DEMO.zip" matching slot "2.0.0" not found.',
      );
      expect(exit).toHaveBeenCalledWith(1);
    } finally {
      exit.mockRestore();
    }
  });

  it('selects the shadowed global primary when --slot primary is passed', async () => {
    const parser = yargs([])
      .strict()
      .command(uninstallCommand)
      .fail(false)
      .locale('en');
    await parser.parseAsync('uninstall demo --slot primary');
    expect(mockUninstallExtensionById).toHaveBeenCalledWith(primaryId, false);
  });

  it('does not treat an extension ID prefix as a slot', async () => {
    const exit = vi
      .spyOn(process, 'exit')
      .mockImplementation(() => undefined as never);
    try {
      await handleUninstall({ name: 'demo', slot: '23456789' });
      expect(mockUninstallExtensionById).not.toHaveBeenCalled();
      expect(mockWriteStderrLine).toHaveBeenCalledWith(
        'Extension "demo" matching slot "23456789" not found.',
      );
      expect(exit).toHaveBeenCalledWith(1);
    } finally {
      exit.mockRestore();
    }
  });

  it('reports a missing slot in the language the settings configure', async () => {
    const exit = vi
      .spyOn(process, 'exit')
      .mockImplementation(() => undefined as never);
    mockLoadSettings.mockReturnValue({
      merged: { general: { language: 'zh' } },
    });
    // Empty so the setting, not the environment, decides the locale.
    vi.stubEnv('QWEN_CODE_LANG', '');
    try {
      await handleUninstall({ name: 'demo', slot: 'nope' });

      expect(mockWriteStderrLine).toHaveBeenCalledWith(
        '未找到匹配槽位 "nope" 的扩展 "demo"。',
      );
      expect(exit).toHaveBeenCalledWith(1);
    } finally {
      exit.mockRestore();
      await initializeI18n('en');
    }
  });

  it('prints committed uninstall warnings', async () => {
    mockUninstallExtension.mockResolvedValueOnce({
      warnings: [
        {
          code: 'extension_preferences_cleanup_failed',
          error: 'cleanup failed',
        },
      ],
    });

    await handleUninstall({ name: 'test-extension' });

    expect(mockWriteStdoutLine).toHaveBeenCalledWith(
      'Extension "test-extension" successfully uninstalled.',
    );
    expect(mockWriteStderrLine).toHaveBeenCalledWith(
      'extension_preferences_cleanup_failed: cleanup failed',
    );
  });

  it('fails closed on undecided folder trust', async () => {
    const { ExtensionManager } = await import('@qwen-code/qwen-code-core');
    mockIsWorkspaceTrusted.mockReturnValueOnce({ isTrusted: undefined });

    await handleUninstall({ name: 'test-extension' });

    expect(ExtensionManager).toHaveBeenCalledWith(
      expect.objectContaining({
        isWorkspaceTrusted: false,
      }),
    );
  });

  it('reports ambiguity when multiple extensions match a source and slot', async () => {
    const exit = vi
      .spyOn(process, 'exit')
      .mockImplementation(() => undefined as never);
    mockGetAllLoadedExtensions.mockReturnValueOnce([
      {
        id: extensionId,
        name: 'plugin-a',
        version: '2.0.0',
        versionSlot: '2.0.0',
        installMetadata: { source: 'https://example.com/marketplace.git' },
      },
      {
        id: 'b'.repeat(64),
        name: 'plugin-b',
        version: '2.0.0',
        versionSlot: '2.0.0',
        installMetadata: { source: 'https://example.com/marketplace.git' },
      },
    ]);
    try {
      await handleUninstall({
        name: 'https://example.com/marketplace.git',
        slot: '2.0.0',
      });
      expect(mockUninstallExtensionById).not.toHaveBeenCalled();
      expect(mockWriteStderrLine).toHaveBeenCalledWith(
        'Multiple extensions match "https://example.com/marketplace.git" and slot "2.0.0". Use the extension name.',
      );
      expect(exit).toHaveBeenCalledWith(1);
    } finally {
      exit.mockRestore();
    }
  });
});
