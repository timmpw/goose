/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  checkForExtensionUpdate,
  extractArchiveFile,
  extractFile,
  isArchiveShapedUrl,
  isSupportedArchivePath,
  isSupportedArchiveUrl,
  parseGitHubRepoForReleases,
} from './github.js';
import * as os from 'node:os';
import * as fs from 'node:fs/promises';
import * as fsSync from 'node:fs';
import * as path from 'node:path';
import { randomBytes } from 'node:crypto';
import * as tar from 'tar';
import * as archiver from 'archiver';
import {
  ExtensionUpdateState,
  type Extension,
  type ExtensionManager,
} from './extensionManager.js';
import type { ExtensionInstallMetadata } from '../config/config.js';
import { EXTENSIONS_CONFIG_FILENAME } from './variables.js';
import { QODER_PLUGIN_MANIFEST } from './qoder-converter.js';
import { ExtensionStorage } from './storage.js';
import { assertTarArchiveLinksAreSafe } from './archive-safety.js';
import { AGENT_PLUGIN_SCHEMA } from './agent-plugins-v1/index.js';

describe('extension source helpers', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  async function withTempDir<T>(
    prefix: string,
    fn: (dir: string) => Promise<T>,
  ): Promise<T> {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), prefix));
    try {
      return await fn(dir);
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  }

  async function caught(fn: () => unknown): Promise<unknown> {
    try {
      await fn();
    } catch (error: unknown) {
      return error;
    }
    return undefined;
  }

  function expectRedacted(message: string, redactedUrl: string): void {
    expect(message).toContain(redactedUrl);
    expect(message).not.toContain('user');
    expect(message).not.toContain('token');
  }

  const tgz = (file: string, cwd: string, entries: string[]) =>
    tar.c({ gzip: true, file, cwd }, entries);

  async function writeArchive(
    file: string,
    add: (archive: archiver.Archiver) => void,
    format: archiver.Format = 'zip',
    options?: archiver.ArchiverOptions,
  ): Promise<void> {
    const output = fsSync.createWriteStream(file);
    const archive = archiver.create(format, options);
    const streamFinished = new Promise((resolve, reject) => {
      output.on('close', () => resolve(null));
      archive.on('error', reject);
    });
    archive.pipe(output);
    add(archive);
    await archive.finalize();
    await streamFinished;
  }

  type ZipEntry = { name: string; content: string };

  async function createZipBuffer(
    tempDir: string,
    entries: ZipEntry[],
  ): Promise<Buffer> {
    const archivePath = path.join(tempDir, `archive-${Date.now()}.zip`);
    await writeArchive(archivePath, (archive) => {
      for (const entry of entries) {
        archive.append(entry.content, { name: entry.name });
      }
    });
    return fs.readFile(archivePath);
  }

  const zipManifest = (
    dir: string,
    config: object,
    name = EXTENSIONS_CONFIG_FILENAME,
  ) => createZipBuffer(dir, [{ name, content: JSON.stringify(config) }]);

  const exampleZip = 'https://example.com/extension.zip';
  describe('checkForExtensionUpdate', () => {
    const { UP_TO_DATE, UPDATE_AVAILABLE, NOT_UPDATABLE } =
      ExtensionUpdateState;

    const managerReturning = (config: { name: string; version: string }) =>
      ({
        loadExtensionConfig: vi.fn().mockReturnValue(config),
      }) as unknown as ExtensionManager;

    // Reads the real extracted/converted manifest (asserting it exists first).
    function readingManager(checkExtracted = false): ExtensionManager {
      const loadExtensionConfig = vi.fn(
        ({ extensionDir }: { extensionDir: string }) => {
          const manifest = path.join(extensionDir, EXTENSIONS_CONFIG_FILENAME);
          if (checkExtracted) expect(fsSync.existsSync(manifest)).toBe(true);
          return JSON.parse(fsSync.readFileSync(manifest, 'utf-8'));
        },
      );
      return { loadExtensionConfig } as unknown as ExtensionManager;
    }

    it.skipIf(process.platform === 'win32')(
      'does not try to extract uploaded archive metadata sources',
      async () => {
        const source = `upload:v1:${randomBytes(8).toString('hex')}:extension.zip`;
        await withTempDir('uploaded-archive-update-test-', async (tempDir) => {
          const previousCwd = process.cwd();
          process.chdir(tempDir);
          try {
            const uploaded = { name: 'uploaded', version: '2.0.0' };
            await fs.writeFile(source, await zipManifest(tempDir, uploaded));
            const extension = {
              name: 'uploaded',
              version: '1.0.0',
              installMetadata: { type: 'local' as const, source },
            } as Extension;
            const mockManager = managerReturning({ ...uploaded });

            await expect(
              checkForExtensionUpdate(extension, mockManager),
            ).resolves.toBe(NOT_UPDATABLE);
            expect(mockManager.loadExtensionConfig).not.toHaveBeenCalled();
          } finally {
            await fs.rm(source, { force: true });
            process.chdir(previousCwd);
          }
        });
      },
    );

    const mockExtensionManager = {
      loadExtensionConfig: vi.fn(),
    } as unknown as ExtensionManager;

    function createExtension(overrides: Partial<Extension> = {}): Extension {
      return {
        id: 'test-id',
        name: 'test',
        path: '/ext',
        version: '1.0.0',
        isActive: true,
        config: { name: 'test', version: '1.0.0' },
        contextFiles: [],
        ...overrides,
      };
    }

    function check(
      installMetadata: ExtensionInstallMetadata,
      manager = mockExtensionManager,
      signal?: AbortSignal,
      overrides: Partial<Extension> = {},
    ): Promise<ExtensionUpdateState> {
      return checkForExtensionUpdate(
        createExtension({ ...overrides, installMetadata }),
        manager,
        signal,
      );
    }

    it.each([
      ['link', { type: 'link' as const, source: '' }],
      [
        'git',
        { type: 'git' as const, source: 'https://github.com/owner/repo' },
      ],
      [
        'github-release',
        {
          type: 'github-release' as const,
          source: 'owner/repo',
          releaseTag: 'v1',
        },
      ],
      [
        'archive-url',
        { type: 'archive-url' as const, source: 'https://example.com/ext.zip' },
      ],
      ['npm', { type: 'npm' as const, source: '@scope/ext' }],
    ])(
      'reports %s extensions as not updatable without network access',
      async (_type, installMetadata) => {
        expect(await check(installMetadata)).toBe(NOT_UPDATABLE);
        expect(mockExtensionManager.loadExtensionConfig).not.toHaveBeenCalled();
      },
    );

    it.each([
      [
        'should return UPDATE_AVAILABLE for local extension with different version',
        '2.0.0',
        UPDATE_AVAILABLE,
      ],
      [
        'should return UP_TO_DATE for local extension with same version',
        '1.0.0',
        UP_TO_DATE,
      ],
    ])('%s', async (_title, sourceVersion, expected) => {
      const manager = managerReturning({
        name: 'test',
        version: sourceVersion,
      });
      expect(
        await check({ type: 'local', source: '/path/to/source' }, manager),
      ).toBe(expected);
    });

    it('should convert a local Qoder plugin before checking for updates', async () => {
      await withTempDir('local-qoder-update-test-', async (tempDir) => {
        await fs.mkdir(path.join(tempDir, '.qoder-plugin'));
        await fs.writeFile(
          path.join(tempDir, QODER_PLUGIN_MANIFEST),
          JSON.stringify({ name: 'sample-qoder-plugin', version: '2.0.0' }),
        );

        const result = await check(
          { type: 'local', source: tempDir, originSource: 'Qoder' },
          readingManager(),
        );

        expect(result).toBe(UPDATE_AVAILABLE);
        expect(await fs.readdir(tempDir)).toEqual(['.qoder-plugin']);
      });
    });

    it('does not convert a local marketplace checkout during update checks', async () => {
      await withTempDir('local-marketplace-update-test-', async (tempDir) => {
        const manager = managerReturning({
          name: 'sample-plugin',
          version: '1.0.0',
        });

        const result = await check(
          {
            type: 'local',
            source: tempDir,
            originSource: 'Claude',
            pluginName: 'sample-plugin',
          },
          manager,
        );

        expect(result).toBe(UP_TO_DATE);
        expect(manager.loadExtensionConfig).toHaveBeenCalledWith({
          extensionDir: tempDir,
        });
        expect(await fs.readdir(tempDir)).toEqual([]);
      });
    });

    it('should return NOT_UPDATABLE for local extension when source cannot be loaded', async () => {
      const manager = {
        loadExtensionConfig: vi.fn().mockImplementation(() => {
          throw new Error('Cannot load config');
        }),
      } as unknown as ExtensionManager;

      expect(
        await check({ type: 'local', source: '/path/to/source' }, manager),
      ).toBe(NOT_UPDATABLE);
    });

    async function writeManifestZip(
      dir: string,
      file: string,
      config: object,
      manifestName?: string,
    ): Promise<string> {
      const archivePath = path.join(dir, file);
      await fs.writeFile(
        archivePath,
        await zipManifest(dir, config, manifestName),
      );
      return archivePath;
    }

    const geminiArchive = (dir: string) =>
      writeManifestZip(
        dir,
        'gemini-extension.zip',
        { name: 'gemini-archive-extension', version: '2.0.0' },
        'gemini-extension.json',
      );
    const qwenArchive = (dir: string) =>
      writeManifestZip(dir, 'qwen-extension.zip', {
        name: 'local-archive-extension',
        version: '2.0.0',
      });

    function abortOnCheck(n: number, error: unknown): AbortSignal {
      let abortChecks = 0;
      return {
        throwIfAborted: () => {
          abortChecks += 1;
          if (abortChecks >= n) throw error;
        },
      } as unknown as AbortSignal;
    }

    it('should convert a local Gemini archive before checking for updates', async () => {
      await withTempDir('local-archive-update-test-', async (tempDir) => {
        const source = await geminiArchive(tempDir);
        expect(
          await check({ type: 'local', source }, readingManager(true)),
        ).toBe(UPDATE_AVAILABLE);
      });
    });

    it('should return UPDATE_AVAILABLE for local archive extension with different version', async () => {
      await withTempDir('local-archive-update-test-', async (tempDir) => {
        const source = await qwenArchive(tempDir);
        const manager = managerReturning({
          name: 'local-archive-extension',
          version: '2.0.0',
        });

        expect(await check({ type: 'local', source }, manager)).toBe(
          UPDATE_AVAILABLE,
        );
        expect(manager.loadExtensionConfig).toHaveBeenCalledWith({
          extensionDir: expect.stringContaining('extension-archive-update-'),
        });
      });
    });

    it('should propagate an abort observed after extracting a local archive', async () => {
      await withTempDir('local-archive-abort-test-', async (tempDir) => {
        const source = await qwenArchive(tempDir);
        const manager = {
          loadExtensionConfig: vi.fn(),
        } as unknown as ExtensionManager;
        const abortError = new DOMException('Aborted', 'AbortError');

        await expect(
          check(
            { type: 'local', source },
            manager,
            abortOnCheck(3, abortError),
          ),
        ).rejects.toBe(abortError);
        expect(manager.loadExtensionConfig).not.toHaveBeenCalled();
      });
    });

    it('should clean up a converted local archive when aborted after conversion', async () => {
      await withTempDir('converted-archive-abort-test-', async (tempDir) => {
        const convertedDir = path.join(tempDir, 'converted');
        const source = await geminiArchive(tempDir);
        vi.spyOn(ExtensionStorage, 'createTmpDir').mockImplementation(
          async () => {
            await fs.mkdir(convertedDir);
            return convertedDir;
          },
        );
        const abortError = new DOMException('Aborted', 'AbortError');

        await expect(
          check(
            { type: 'local', source },
            {} as ExtensionManager,
            abortOnCheck(4, abortError),
          ),
        ).rejects.toBe(abortError);
        await expect(fs.stat(convertedDir)).rejects.toMatchObject({
          code: 'ENOENT',
        });
      });
    });
  });

  describe('extractArchiveFile', () => {
    let tempDir: string;

    beforeEach(async () => {
      tempDir = await fs.mkdtemp(
        path.join(os.tmpdir(), 'extension-archive-test-'),
      );
    });

    afterEach(async () => {
      await fs.rm(tempDir, { recursive: true, force: true });
    });

    const MISSING_MANIFEST =
      'Extension archive is missing a supported extension manifest.';

    const readText = (...segments: string[]) =>
      fs.readFile(path.join(tempDir, ...segments), 'utf-8');

    // A `buildDir` (removed afterwards) keeps createZipBuffer's scratch zip
    // out of the extraction root.
    async function stageZip(
      file: string,
      entries: ZipEntry[],
      buildDir?: string,
    ): Promise<string> {
      const archivePath = path.join(tempDir, file);
      const buildPath = buildDir ? path.join(tempDir, buildDir) : tempDir;
      if (buildDir) await fs.mkdir(buildPath);
      const archive = await createZipBuffer(buildPath, entries);
      if (buildDir) await fs.rm(buildPath, { recursive: true, force: true });
      await fs.writeFile(archivePath, archive);
      return archivePath;
    }

    const manifestEntry = (name: string, dir = ''): ZipEntry => ({
      name: `${dir}${EXTENSIONS_CONFIG_FILENAME}`,
      content: JSON.stringify({ name, version: '1.0.0' }),
    });

    it('should explain when a local archive is missing an extension manifest', async () => {
      const invalidArchivePath = await stageZip('invalid.zip', [
        { name: 'README.md', content: 'not an extension' },
      ]);

      await expect(
        extractArchiveFile(invalidArchivePath, tempDir),
      ).rejects.toThrow(MISSING_MANIFEST);
    });

    it('should extract and flatten a tar.gz archive with a wrapped extension directory', async () => {
      const archivePath = path.join(tempDir, 'wrapped-extension.tar.gz');
      const sourceRoot = path.join(tempDir, 'tar-source');
      const wrappedDir = path.join(sourceRoot, 'wrapped-extension');
      await fs.mkdir(wrappedDir, { recursive: true });
      await fs.writeFile(
        path.join(wrappedDir, EXTENSIONS_CONFIG_FILENAME),
        JSON.stringify({ name: 'tar-wrapped-extension', version: '1.0.0' }),
      );
      await tgz(archivePath, sourceRoot, ['wrapped-extension']);
      await fs.rm(sourceRoot, { recursive: true, force: true });

      await extractArchiveFile(archivePath, tempDir);

      await expect(readText(EXTENSIONS_CONFIG_FILENAME)).resolves.toContain(
        'tar-wrapped-extension',
      );
    });

    it('should extract and flatten a wrapped Qoder plugin archive', async () => {
      const archivePath = await stageZip('wrapped-qoder-plugin.zip', [
        {
          name: `wrapped/${QODER_PLUGIN_MANIFEST}`,
          content: JSON.stringify({ name: 'sample-qoder-plugin' }),
        },
        { name: 'wrapped/system-prompt.md', content: '# System context' },
      ]);

      await extractArchiveFile(archivePath, tempDir);

      await expect(readText(QODER_PLUGIN_MANIFEST)).resolves.toContain(
        'sample-qoder-plugin',
      );
      await expect(readText('system-prompt.md')).resolves.toBe(
        '# System context',
      );
    });

    it('should extract and flatten a wrapped Agent Plugin archive', async () => {
      const manifest = JSON.stringify({
        $schema: AGENT_PLUGIN_SCHEMA,
        name: 'portable-plugin',
      });
      const skill =
        '---\nname: direct\ndescription: Direct skill\n---\nPortable instructions.';
      const archivePath = await stageZip('wrapped-agent-plugin.zip', [
        { name: 'wrapped/plugin.json', content: manifest },
        { name: 'wrapped/skills/direct/SKILL.md', content: skill },
      ]);

      await extractArchiveFile(archivePath, tempDir);

      await expect(readText('plugin.json')).resolves.toBe(manifest);
      await expect(readText('skills', 'direct', 'SKILL.md')).resolves.toBe(
        skill,
      );
    });

    it('should flatten wrapped archives when the archive file is in the destination', async () => {
      const archivePath = await stageZip(
        'downloaded-extension.zip',
        [
          manifestEntry('wrapped-with-readme-extension', 'wrapped/'),
          { name: 'README.md', content: 'readme' },
        ],
        'archive-build',
      );

      await extractArchiveFile(archivePath, tempDir);

      await expect(readText(EXTENSIONS_CONFIG_FILENAME)).resolves.toContain(
        'wrapped-with-readme-extension',
      );
      await expect(readText('README.md')).resolves.toBe('readme');
      await expect(fs.stat(archivePath)).resolves.toBeDefined();
    });

    it('should not flatten when the archive root already has a manifest', async () => {
      const archivePath = await stageZip('root-and-wrapper.zip', [
        manifestEntry('root-extension'),
        manifestEntry('wrapped-extension', 'wrapped/'),
      ]);

      await extractArchiveFile(archivePath, tempDir);

      await expect(readText(EXTENSIONS_CONFIG_FILENAME)).resolves.toContain(
        'root-extension',
      );
      await expect(
        readText('wrapped', EXTENSIONS_CONFIG_FILENAME),
      ).resolves.toContain('wrapped-extension');
    });

    it('should reject flattening when wrapper contents collide with root files', async () => {
      const archivePath = await stageZip(
        'colliding-wrapper.zip',
        [
          manifestEntry('wrapped-extension', 'wrapped/'),
          { name: 'wrapped/README.md', content: 'wrapped readme' },
          { name: 'README.md', content: 'root readme' },
        ],
        'collision-build',
      );

      await expect(extractArchiveFile(archivePath, tempDir)).rejects.toThrow(
        /Extension archive could not be extracted.*Extension archive cannot be flattened because "README.md" exists at both the archive root and inside "wrapped"\./,
      );
      await expect(readText('README.md')).resolves.toBe('root readme');
      await expect(
        readText('wrapped', EXTENSIONS_CONFIG_FILENAME),
      ).resolves.toContain('wrapped-extension');
    });

    it('should not flatten archives with multiple top-level entries', async () => {
      const archivePath = await stageZip('multiple-entries.zip', [
        manifestEntry('wrapped-extension', 'wrapped/'),
        { name: 'README.md', content: 'readme' },
        { name: 'LICENSE', content: 'license' },
      ]);

      await expect(extractArchiveFile(archivePath, tempDir)).rejects.toThrow(
        MISSING_MANIFEST,
      );
      await expect(
        readText('wrapped', EXTENSIONS_CONFIG_FILENAME),
      ).resolves.toContain('wrapped-extension');
    });

    it('should not flatten archives without a top-level directory', async () => {
      const archivePath = await stageZip('files-only.zip', [
        manifestEntry('files-only-extension'),
        { name: 'README.md', content: 'readme' },
      ]);

      await extractArchiveFile(archivePath, tempDir);

      await expect(readText(EXTENSIONS_CONFIG_FILENAME)).resolves.toContain(
        'files-only-extension',
      );
    });

    it('should not flatten a top-level directory without a supported manifest', async () => {
      const archivePath = await stageZip('unsupported-wrapper.zip', [
        { name: 'wrapped/README.md', content: 'not an extension' },
      ]);

      await expect(extractArchiveFile(archivePath, tempDir)).rejects.toThrow(
        MISSING_MANIFEST,
      );
      await expect(readText('wrapped', 'README.md')).resolves.toBe(
        'not an extension',
      );
    });

    it('should identify supported archive paths and URLs', () => {
      expect(isSupportedArchivePath('/tmp/extension.zip')).toBe(true);
      expect(isSupportedArchivePath('/tmp/extension.tar.gz')).toBe(true);
      expect(isSupportedArchivePath('/tmp/extension.tgz')).toBe(false);
      expect(isSupportedArchiveUrl(exampleZip)).toBe(true);
      expect(isSupportedArchiveUrl('http://example.com/extension.zip')).toBe(
        false,
      );
      expect(
        isSupportedArchiveUrl('https://example.com/extension.tar.gz'),
      ).toBe(true);
      // A query string must not hide the archive extension.
      expect(
        isSupportedArchiveUrl('https://example.com/extension.zip?token=1'),
      ).toBe(true);
      expect(isSupportedArchiveUrl('git@github.com:owner/repo.git')).toBe(
        false,
      );
    });

    it('should classify archive-shaped URLs regardless of scheme', () => {
      expect(isArchiveShapedUrl('http://example.com/extension.zip')).toBe(true);
      expect(isArchiveShapedUrl('https://example.com/extension.tar.gz')).toBe(
        true,
      );
      expect(isArchiveShapedUrl('HTTP://example.com/ext.zip#frag')).toBe(true);
      // A query string must not hide the archive extension.
      expect(isArchiveShapedUrl('http://example.com/ext.zip?token=1')).toBe(
        true,
      );
      expect(isArchiveShapedUrl('http://example.com/extension.tgz')).toBe(
        false,
      );
      expect(isArchiveShapedUrl('http://example.com/repo')).toBe(false);
      // Unparseable URLs classify as false, never throw.
      expect(isArchiveShapedUrl('http://exa mple.com/plugin.zip')).toBe(false);
    });
  });

  describe('parseGitHubRepoForReleases', () => {
    function expectParsed(source: string, expectedRepo = 'repo'): void {
      const { owner, repo } = parseGitHubRepoForReleases(source);
      expect(owner).toBe('owner');
      expect(repo).toBe(expectedRepo);
    }

    const expectInvalid = (
      source: string,
      message = `Invalid GitHub repository source: ${source}. Expected "owner/repo" or a github repo uri.`,
    ) => expect(() => parseGitHubRepoForReleases(source)).toThrow(message);

    it('should parse owner and repo from a full GitHub URL', () =>
      expectParsed('https://github.com/owner/repo.git'));

    it('should parse owner and repo from a full GitHub UR without .git', () =>
      expectParsed('https://github.com/owner/repo'));

    it('should not strip .git from the middle of a repo name (GitHub Pages)', () =>
      expectParsed(
        'https://github.com/owner/owner.github.io',
        'owner.github.io',
      ));

    it('should only strip a trailing .git, not an embedded one', () => {
      const { repo } = parseGitHubRepoForReleases(
        'owner/my.gitignore-tools.git',
      );
      expect(repo).toBe('my.gitignore-tools');
    });

    it('should fail on a GitHub SSH URL', () =>
      expectInvalid(
        'git@github.com:owner/repo.git',
        'GitHub release-based extensions are not supported for SSH. You must use an HTTPS URI with a personal access token to download releases from private repositories. You can set your personal access token in the GITHUB_TOKEN environment variable and install the extension via SSH.',
      ));

    it.each([
      'git@gitlab.com:owner/repo.git',
      'git@owned.invalid:owner/repo.git',
      'git@github.com.evil.com:owner/repo.git',
      'ssh-user@corp.example:owner/repo.git',
    ])('should fail on a non-GitHub SCP SSH URL (%s)', (source) =>
      expectInvalid(source),
    );

    it('should fail on a non-GitHub URL', () =>
      expectInvalid('https://example.com/owner/repo.git'));

    it('should redact URL credentials in invalid source errors', async () => {
      const error = await caught(() =>
        parseGitHubRepoForReleases(
          'https://user:token@example.com/owner/repo.git',
        ),
      );

      expectRedacted(
        String(error),
        'https://***REDACTED***@example.com/owner/repo.git',
      );
    });

    it('should parse owner and repo from a shorthand string', () =>
      expectParsed('owner/repo'));

    it('should handle .git suffix in repo name', () =>
      expectParsed('owner/repo.git'));

    it('should throw error for invalid source format', () =>
      expectInvalid('invalid-format'));

    it('should throw error for source with too many parts', () =>
      expectInvalid('https://github.com/owner/repo/extra'));
  });

  describe('extractFile', () => {
    let tempDir: string;

    async function getFileSize(filePath: string): Promise<number> {
      try {
        return (await fs.stat(filePath)).size;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return 0;
        throw error;
      }
    }

    async function waitForFileData(filePath: string): Promise<void> {
      // Poll on a wall-clock budget (~10s, under the 15s test ceiling), not an
      // iteration count: 1_000 sub-millisecond setImmediate turns could elapse
      // while tar I/O lags on a contended runner, the source of the "Timed out
      // waiting for extracted data" flake.
      for (let attempt = 0; attempt < 2_000; attempt += 1) {
        if ((await getFileSize(filePath)) > 0) return;
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
      throw new Error(`Timed out waiting for extracted data at ${filePath}`);
    }

    async function waitForStableFileSize(filePath: string): Promise<number> {
      let previousSize = -1;
      let stableChecks = 0;
      for (let attempt = 0; attempt < 100; attempt += 1) {
        await new Promise((resolve) => setImmediate(resolve));
        const size = await getFileSize(filePath);
        if (size === previousSize) {
          stableChecks += 1;
          if (stableChecks === 3) return size;
        } else {
          previousSize = size;
          stableChecks = 0;
        }
      }
      throw new Error(`Extracted data did not stop changing at ${filePath}`);
    }

    beforeEach(async () => {
      tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'gemini-test-'));
    });

    afterEach(async () => {
      await fs.rm(tempDir, { recursive: true, force: true });
    });

    const inTemp = (name: string) => path.join(tempDir, name);

    async function makeDest(name = 'extracted'): Promise<string> {
      await fs.mkdir(inTemp(name));
      return inTemp(name);
    }

    const extractAllowingLinks = (archivePath: string, dest: string) =>
      extractFile(archivePath, dest, undefined, {
        allowContainedSymlinks: true,
      });

    // Aborts once extraction has written data; the destination must stay
    // half-written.
    async function expectCancelledMidway(
      archivePath: string,
      extractionDest: string,
      fullSize: number,
      reasonMessage: string,
    ): Promise<void> {
      const extractedFilePath = path.join(extractionDest, 'large.bin');
      const controller = new AbortController();
      const abortReason = new Error(reasonMessage);
      const extraction = extractFile(
        archivePath,
        extractionDest,
        controller.signal,
      );
      try {
        await waitForFileData(extractedFilePath);
      } catch (error) {
        controller.abort(error);
        await extraction.catch(() => undefined);
        throw error;
      }
      controller.abort(abortReason);
      await expect(extraction).rejects.toBe(abortReason);
      expect(await waitForStableFileSize(extractedFilePath)).toBeLessThan(
        fullSize,
      );
    }

    async function tarAgentsSymlink(
      stageName: string,
      archiveName: string,
    ): Promise<string> {
      const stage = inTemp(stageName);
      await fs.mkdir(stage);
      await fs.writeFile(path.join(stage, 'CLAUDE.md'), '# guide\n');
      await fs.symlink('CLAUDE.md', path.join(stage, 'AGENTS.md'));
      const archivePath = inTemp(archiveName);
      await tgz(archivePath, stage, ['CLAUDE.md', 'AGENTS.md']);
      return archivePath;
    }

    it('should extract a .tar.gz file', async () => {
      const archivePath = inTemp('test.tar.gz');
      const extractionDest = await makeDest();
      await fs.writeFile(inTemp('test.txt'), 'hello tar');
      await tgz(archivePath, tempDir, ['test.txt']);

      await extractFile(archivePath, extractionDest);

      expect(
        await fs.readFile(path.join(extractionDest, 'test.txt'), 'utf-8'),
      ).toBe('hello tar');
    });

    it('should cancel while scanning a tar archive', async () => {
      const archivePath = inTemp('scan-cancel.tar.gz');
      await fs.writeFile(inTemp('large.bin'), randomBytes(16 * 1024 * 1024));
      await tgz(archivePath, tempDir, ['large.bin']);

      const controller = new AbortController();
      const abortReason = new Error('cancel tar scan');
      const scan = assertTarArchiveLinksAreSafe(archivePath, controller.signal);
      setImmediate(() => controller.abort(abortReason));
      await expect(scan).rejects.toBe(abortReason);
    });

    it('aborts a tar extraction midway and leaves remaining entries unwritten', async () => {
      const archivePath = inTemp('extract-cancel-multi.tar.gz');
      const extractionDest = await makeDest();
      const sourceDir = await makeDest('multi-source');
      // Enough entries that the abort, which fires a few milliseconds after
      // the first file lands, is guaranteed to arrive before tar.x finishes.
      const entryCount = 256;
      const entrySize = 128 * 1024;
      const payload = randomBytes(entrySize);
      const entries: string[] = [];
      await Promise.all(
        Array.from({ length: entryCount }, async (_, index) => {
          const name = `entry-${index}.bin`;
          entries.push(name);
          await fs.writeFile(path.join(sourceDir, name), payload);
        }),
      );
      await tgz(archivePath, sourceDir, entries);

      const controller = new AbortController();
      const abortReason = new Error('cancel tar extraction');
      const extraction = extractFile(
        archivePath,
        extractionDest,
        controller.signal,
      );
      await waitForFileData(path.join(extractionDest, 'entry-0.bin'));
      controller.abort(abortReason);

      await expect(extraction).rejects.toBe(abortReason);
      // `onEntry` cancels between entries; without the guard, tar.x runs the
      // whole archive to completion and this assertion fails.
      expect((await fs.readdir(extractionDest)).length).toBeLessThan(
        entryCount,
      );
    });

    it('aborts a single-entry tar.gz extraction after the entry is fully written', async () => {
      const archivePath = inTemp('extract-cancel-single.tar.gz');
      const extractionDest = await makeDest();
      const sourceDir = await makeDest('single-source');
      const content = randomBytes(32 * 1024 * 1024);
      await fs.writeFile(path.join(sourceDir, 'large.bin'), content);
      await tgz(archivePath, sourceDir, ['large.bin']);

      const controller = new AbortController();
      const abortReason = new Error('cancel tar extraction');
      const extraction = extractFile(
        archivePath,
        extractionDest,
        controller.signal,
      );
      await waitForFileData(path.join(extractionDest, 'large.bin'));
      controller.abort(abortReason);

      // Cancellation is entry-granular: `onEntry` fires only before the single
      // entry, so once it starts writing the abort is not observed until tar.x
      // resolves and the trailing `signal?.throwIfAborted()` rejects. The entry
      // must still be written in full — that is the cost of the entry-granular
      // contract.
      await expect(extraction).rejects.toBe(abortReason);
      expect(
        await waitForStableFileSize(path.join(extractionDest, 'large.bin')),
      ).toBe(content.length);
    });

    it('aborts a compressible tar.gz extraction without crashing the process', async () => {
      const archivePath = inTemp('extract-cancel-compressible.tar.gz');
      const extractionDest = await makeDest();
      const sourceDir = await makeDest('compressible-source');
      // A highly compressible, many-entry archive keeps tar 8's gzip codec
      // draining well after the first file lands. Destroying the input stream
      // mid-drain (the pre-fix behavior) makes tar enqueue on a closed
      // ReadableStream controller and raises an uncaught ERR_INVALID_STATE
      // that kills the process; the fix must surface the abort reason cleanly.
      const entryCount = 800;
      const entrySize = 32 * 1024;
      const payload = Buffer.alloc(entrySize, 0x41);
      const entries: string[] = [];
      await Promise.all(
        Array.from({ length: entryCount }, async (_, index) => {
          const name = `entry-${index}.bin`;
          entries.push(name);
          await fs.writeFile(path.join(sourceDir, name), payload);
        }),
      );
      await tgz(archivePath, sourceDir, entries);

      const controller = new AbortController();
      const abortReason = new Error('cancel compressible tar extraction');
      const extraction = extractFile(
        archivePath,
        extractionDest,
        controller.signal,
      );
      await waitForFileData(path.join(extractionDest, 'entry-0.bin'));
      controller.abort(abortReason);

      await expect(extraction).rejects.toBe(abortReason);
    });

    it.skipIf(process.platform === 'win32')(
      'should reject symlink entries in tar archives',
      async () => {
        const archivePath = inTemp('symlink.tar.gz');
        const extractionDest = await makeDest();
        const sourceDir = await makeDest('source');
        const outsideDir = await makeDest('outside');
        await fs.symlink(outsideDir, path.join(sourceDir, 'escape-link'));
        await tgz(archivePath, sourceDir, ['escape-link']);

        await expect(extractFile(archivePath, extractionDest)).rejects.toThrow(
          'Tar archive contains unsupported link entry: escape-link',
        );
        await expect(
          fs.lstat(path.join(extractionDest, 'escape-link')),
        ).rejects.toThrow();
      },
    );

    it('should extract a .zip file', async () => {
      const archivePath = inTemp('test.zip');
      const extractionDest = await makeDest();
      const dummyFilePath = inTemp('test.txt');
      await fs.writeFile(dummyFilePath, 'hello zip');
      await writeArchive(archivePath, (archive) =>
        archive.file(dummyFilePath, { name: 'test.txt' }),
      );

      await extractFile(archivePath, extractionDest);

      expect(
        await fs.readFile(path.join(extractionDest, 'test.txt'), 'utf-8'),
      ).toBe('hello zip');
    });

    it('should cancel while extracting a zip archive', async () => {
      const archivePath = inTemp('extract-cancel.zip');
      const content = Buffer.alloc(64 * 1024 * 1024, 0x61);
      const extractionDest = await makeDest();
      await writeArchive(archivePath, (archive) =>
        archive.append(content, { name: 'large.bin' }),
      );

      await expectCancelledMidway(
        archivePath,
        extractionDest,
        content.length,
        'cancel zip extraction',
      );
    });

    it('should reject symlink entries in zip archives', async () => {
      const archivePath = inTemp('symlink.zip');
      const extractionDest = await makeDest();
      await writeArchive(archivePath, (archive) =>
        archive.symlink('escape-link', '/tmp/outside-target'),
      );

      await expect(extractFile(archivePath, extractionDest)).rejects.toThrow(
        'Zip archive contains unsupported symbolic link entry: escape-link',
      );
      await expect(
        fs.lstat(path.join(extractionDest, 'escape-link')),
      ).rejects.toThrow();
    });

    it.skipIf(process.platform === 'win32')(
      'should reject zip extraction through an existing symlink',
      async () => {
        const archivePath = inTemp('existing-symlink.zip');
        const extractionDest = await makeDest();
        const outsideDir = await makeDest('outside');
        await fs.symlink(outsideDir, path.join(extractionDest, 'escape'));
        await writeArchive(archivePath, (archive) =>
          archive.append('outside write', { name: 'escape/file.txt' }),
        );

        await expect(extractFile(archivePath, extractionDest)).rejects.toThrow(
          'Refusing to extract through non-directory path',
        );
        await expect(
          fs.lstat(path.join(outsideDir, 'file.txt')),
        ).rejects.toThrow();
      },
    );

    // Issue #9724: the older-Git fallback installs public repositories that
    // carry in-repo symlinks. Containment is asserted here through the real
    // extraction path, not inferred from the tar library's own behaviour.
    it.skipIf(process.platform === 'win32')(
      'extracts a tar.gz carrying a contained symlink when allowed',
      async () => {
        const extractionDest = await makeDest('extracted-contained');
        const archivePath = await tarAgentsSymlink(
          'superpowers-stage',
          'contained.tar.gz',
        );

        await extractAllowingLinks(archivePath, extractionDest);

        const link = await fs.lstat(path.join(extractionDest, 'AGENTS.md'));
        expect(link.isSymbolicLink()).toBe(true);
        expect(await fs.readlink(path.join(extractionDest, 'AGENTS.md'))).toBe(
          'CLAUDE.md',
        );
      },
    );

    it.skipIf(process.platform === 'win32')(
      'fails when a contained symlink cannot be extracted',
      async () => {
        const extractionDest = inTemp('strict-symlink-dest');
        await fs.mkdir(path.join(extractionDest, 'AGENTS.md'), {
          recursive: true,
        });
        await fs.writeFile(
          path.join(extractionDest, 'AGENTS.md', 'blocking-file'),
          'block replacement\n',
        );
        const archivePath = await tarAgentsSymlink(
          'strict-symlink-stage',
          'strict-symlink.tar.gz',
        );

        await expect(
          extractAllowingLinks(archivePath, extractionDest),
        ).rejects.toThrow();
      },
    );

    it.skipIf(process.platform === 'win32')(
      'refuses a tar.gz whose symlink escapes the destination, writing nothing',
      async () => {
        const stage = await makeDest('escape-stage');
        const extractionDest = await makeDest('extracted-escape');
        const outsideDir = await makeDest('outside-escape');
        await fs.writeFile(path.join(outsideDir, 'canary.txt'), 'ORIGINAL\n');
        await fs.symlink('../outside-escape', path.join(stage, 'escape'));
        const archivePath = inTemp('escape.tar.gz');
        await tgz(archivePath, stage, ['escape']);

        await expect(
          extractAllowingLinks(archivePath, extractionDest),
        ).rejects.toThrow('unsupported link entry');
        // The escaping link is refused before extraction begins, so the
        // destination stays empty and the file outside it is untouched.
        expect(await fs.readdir(extractionDest)).toEqual([]);
        expect(
          await fs.readFile(path.join(outsideDir, 'canary.txt'), 'utf8'),
        ).toBe('ORIGINAL\n');
      },
    );

    it.skipIf(process.platform === 'win32')(
      'rejects a later entry beneath an earlier symlink before extraction',
      async () => {
        const archivePath = inTemp('symlink-descendant.tar.gz');
        const extractionDest = await makeDest('symlink-descendant-dest');
        await writeArchive(
          archivePath,
          (archive) => {
            archive.append('target', { name: 'target' });
            archive.symlink('alias', 'target');
            archive.append('must not be written', { name: 'alias/child' });
          },
          'tar',
          { gzip: true },
        );

        await expect(
          extractAllowingLinks(archivePath, extractionDest),
        ).rejects.toThrow('unsupported link entry');
        expect(await fs.readdir(extractionDest)).toEqual([]);
      },
    );

    it('should throw an error for unsupported file types', async () => {
      const unsupportedFilePath = inTemp('test.txt');
      await fs.writeFile(unsupportedFilePath, 'some content');
      const extractionDest = await makeDest();

      await expect(
        extractFile(unsupportedFilePath, extractionDest),
      ).rejects.toThrow('Unsupported file extension for extraction:');
    });
  });
});
