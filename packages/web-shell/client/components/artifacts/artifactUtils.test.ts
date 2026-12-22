// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DaemonHttpError,
  isSessionLevelNotFound,
  type DaemonSessionArtifact,
} from '@qwen-code/sdk/daemon';
import {
  artifactDisplayName,
  artifactKindLabel,
  artifactPreviewDocument,
  loadArtifactPreviewBody,
  downloadWorkspaceFile,
  getArtifactFreshnessKey,
  getArtifactImageMimeType,
  getArtifactTypeLabel,
  getReviewDownloadMimeType,
  isArtifactSnapshotUnavailableError,
  isDownloadOnlyWorkspaceArtifact,
  isOfficeDocumentPath,
  isExcelFile,
  isDocxFile,
  isPdfArtifact,
  isSessionNotFoundArtifactError,
  normalizePath,
  readDaemonHttpErrorInfo,
  readWorkspaceFileAsBlob,
  createProviderArtifactDownloader,
} from './artifactUtils';
import type {
  WebShellArtifactsProvider,
  WebShellSessionArtifact,
} from './session-artifact-contract';

describe('artifactUtils', () => {
  it('shows a workspace file by filename and keeps a title without a file', () => {
    expect(
      artifactDisplayName({
        title: 'Pretty name',
        workspacePath: 'reports/summary.html',
      }),
    ).toBe('summary.html');
    expect(
      artifactDisplayName({
        title: 'Pretty name',
        workspacePath: 'reports\\summary.html',
      }),
    ).toBe('reports\\summary.html');
    expect(
      artifactDisplayName({
        title: 'Table details',
      }),
    ).toBe('Table details');
    expect(
      artifactDisplayName({
        title: 'Fallback',
        workspacePath: '',
      }),
    ).toBe('Fallback');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('builds a preview freshness key from status, updatedAt, and content hash', () => {
    expect(
      getArtifactFreshnessKey({
        status: 'changed',
        updatedAt: '2026-08-24T00:00:00.000Z',
        metadata: { 'qwen.workspace.sha256': 'abc' },
      }),
    ).toBe('changed:2026-08-24T00:00:00.000Z:abc');
    expect(
      getArtifactFreshnessKey({
        status: 'available',
        updatedAt: '2026-08-24T00:00:01.000Z',
      }),
    ).toBe('available:2026-08-24T00:00:01.000Z:');
  });

  it('labels office documents from path or kind', () => {
    expect(artifactKindLabel('file', 'data/table.xlsx')).toBe('Excel');
    expect(artifactKindLabel('document', 'brief.docx')).toBe('Word');
    expect(artifactKindLabel('document', 'deck.pptx')).toBe('PowerPoint');
    expect(artifactKindLabel('document')).toBe('Document');
    expect(isOfficeDocumentPath('reports/a.XLSX')).toBe(true);
    expect(
      isDownloadOnlyWorkspaceArtifact({
        kind: 'file',
        workspacePath: 'a.xlsx',
      }),
    ).toBe(false);
    expect(
      isDownloadOnlyWorkspaceArtifact({
        kind: 'pdf',
        workspacePath: 'paper.pdf',
      }),
    ).toBe(false);
    expect(
      isDownloadOnlyWorkspaceArtifact({
        kind: 'image',
        workspacePath: 'photo.png',
      }),
    ).toBe(false);
    expect(
      isDownloadOnlyWorkspaceArtifact({
        kind: 'file',
        workspacePath: 'notes.md',
      }),
    ).toBe(false);
  });

  it('recognizes xlsx paths and extensionless Excel attachments', () => {
    const mime =
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    expect(isExcelFile('reports/Q3.XLSX', 'application/octet-stream')).toBe(
      true,
    );
    expect(isExcelFile('attachment-id', mime)).toBe(true);
    expect(isExcelFile(undefined, `${mime}; charset=utf-8`)).toBe(true);
    expect(isExcelFile('legacy.xls', mime)).toBe(false);
    expect(isExcelFile('notes.txt', mime)).toBe(false);
    expect(isExcelFile('attachment-id', 'application/octet-stream')).toBe(
      false,
    );
  });

  it.each([
    [{ workspacePath: 'reports/Q3.PDF', mimeType: 'text/markdown' }, true],
    [{ workspacePath: 'report.pdf?download=1#page=2' }, false],
    [
      {
        workspacePath: 'attachment-id',
        mimeType: 'APPLICATION/PDF; charset=binary',
      },
      true,
    ],
    [{ workspacePath: 'report', kind: 'pdf' }, true],
    [
      { workspacePath: 'notes.txt', mimeType: 'application/pdf', kind: 'pdf' },
      true,
    ],
    [{ workspacePath: 'report.docx', mimeType: 'application/pdf' }, true],
    [{ workspacePath: 'graphic.svg', mimeType: 'application/pdf' }, true],
    [{ workspacePath: 'report', mimeType: 'application/octet-stream' }, false],
  ] as const)(
    'recognizes PDF extensions, MIME types and artifact kinds: %j',
    (artifact, expected) => {
      expect(isPdfArtifact(artifact)).toBe(expected);
    },
  );

  it.each([
    'reports/Q3#final.pdf',
    'reports/Q3?final.PDF',
    'reports#approved/report.pdf',
    'reports?approved/report.pdf',
    'reports.xlsx#approved/report.pdf',
    'reports.xlsx?approved/report.pdf',
    'reports/report.svg#final.pdf',
    'reports/report.docx?final.pdf',
    'reports\\Q3#final.PDF',
  ])('previews the literal PDF workspace path %s', (workspacePath) => {
    expect(isPdfArtifact({ workspacePath })).toBe(true);
    expect(isExcelFile(workspacePath)).toBe(false);
    expect(
      isDownloadOnlyWorkspaceArtifact({ kind: 'document', workspacePath }),
    ).toBe(false);
  });

  it.each(['reports/report.pdf#final.svg', 'reports/report.pdf?final.docm'])(
    'keeps the actual non-PDF suffix download-only: %s',
    (workspacePath) => {
      expect(isPdfArtifact({ workspacePath })).toBe(false);
      expect(
        isDownloadOnlyWorkspaceArtifact({
          workspacePath,
          mimeType: 'application/pdf',
        }),
      ).toBe(true);
    },
  );

  it('keeps Excel classification on the actual filename', () => {
    const workspacePath = 'reports.pdf#approved/report.xlsx';
    expect(isPdfArtifact({ workspacePath })).toBe(false);
    expect(isExcelFile(workspacePath)).toBe(true);
    expect(isDownloadOnlyWorkspaceArtifact({ workspacePath })).toBe(false);
  });

  it.each([
    ['reports/Report.DOCX', 'application/octet-stream'],
    ['reports/Q3#final.docx', undefined],
    ['reports/Q3?final.docx', undefined],
    ['reports.xlsx#approved/report.docx', undefined],
    ['reports/report.svg#final.docx', undefined],
    [
      'attachment-id',
      'APPLICATION/VND.OPENXMLFORMATS-OFFICEDOCUMENT.WORDPROCESSINGML.DOCUMENT; charset=binary',
    ],
  ])('previews the literal DOCX file %s', (workspacePath, mimeType) => {
    expect(isDocxFile(workspacePath, mimeType)).toBe(true);
    expect(
      isDownloadOnlyWorkspaceArtifact({
        kind: 'document',
        workspacePath,
        mimeType,
      }),
    ).toBe(false);
  });

  it.each([
    'report.doc',
    'report.docm',
    'report.dotx',
    'report.pdf',
    'report.docx#final.svg',
    'report.docx?final.doc',
  ])(
    'does not override the actual suffix of %s with DOCX MIME',
    (workspacePath) => {
      expect(
        isDocxFile(
          workspacePath,
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        ),
      ).toBe(false);
    },
  );

  it('keeps SVG metadata and generic document kinds outside DOCX preview', () => {
    expect(
      isDownloadOnlyWorkspaceArtifact({
        workspacePath: 'report.docx',
        mimeType: 'image/svg+xml',
      }),
    ).toBe(true);
    expect(isDocxFile('attachment-id', 'application/octet-stream')).toBe(false);
    expect(
      isDownloadOnlyWorkspaceArtifact({
        kind: 'document',
        workspacePath: 'attachment-id',
      }),
    ).toBe(true);
  });

  it('prefers recognized file types before the artifact kind', () => {
    expect(artifactKindLabel('file', 'todolist.md')).toBe('Markdown');
    expect(artifactKindLabel('file', 'preview.html')).toBe('HTML');
    expect(artifactKindLabel('file', 'photo.png')).toBe('Image');
    expect(artifactKindLabel('link', 'report.pdf?download=1')).toBe('PDF');
    expect(artifactKindLabel('file', 'unknown.custom')).toBe('file');
  });

  it.each([
    { workspacePath: 'notes.md' },
    { workspacePath: 'notes.markdown' },
    { workspacePath: 'notes', mimeType: 'text/markdown' },
    { workspacePath: 'notes', mimeType: 'text/markdown; charset=utf-8' },
    { workspacePath: 'report.html' },
    { workspacePath: 'report.htm' },
    { workspacePath: 'report', mimeType: 'text/html' },
    { workspacePath: 'report', mimeType: 'text/html; charset=utf-8' },
  ])('previews document-classified text artifacts', (artifact) => {
    expect(
      isDownloadOnlyWorkspaceArtifact({ kind: 'document', ...artifact }),
    ).toBe(false);
  });

  it.each([
    { workspacePath: 'photo.png' },
    { workspacePath: 'photo', mimeType: 'image/png' },
  ])('previews document-classified raster image artifacts', (artifact) => {
    expect(
      isDownloadOnlyWorkspaceArtifact({ kind: 'document', ...artifact }),
    ).toBe(false);
  });

  it.each([
    ['document', 'graphic.svg', 'image/svg+xml'],
    ['image', 'graphic.svg', 'image/svg+xml'],
    ['file', 'graphic.svg', 'image/svg+xml'],
    ['image', 'graphic.svg', 'image/png'],
    ['image', 'graphic.svg', 'text/html'],
    ['file', 'graphic', 'image/svg+xml'],
  ])('keeps SVG artifacts download-only', (kind, workspacePath, mimeType) => {
    expect(
      isDownloadOnlyWorkspaceArtifact({ kind, workspacePath, mimeType }),
    ).toBe(true);
  });

  it.each([
    ['report.doc', 'text/html'],
    ['report.docm', 'application/pdf'],
    ['graphic.svg', 'application/pdf'],
    ['report.xls', 'image/png'],
    ['clip.mp4', 'image/png'],
  ])(
    'does not let previewable MIME types override download-only paths',
    (workspacePath, mimeType) => {
      expect(isDownloadOnlyWorkspaceArtifact({ workspacePath, mimeType })).toBe(
        true,
      );
    },
  );

  it('rejects directory stats before reading bytes', async () => {
    const readFileBytes = vi.fn();
    const statFile = vi.fn().mockResolvedValue({
      sizeBytes: 0,
      modifiedMs: 1,
      type: 'directory',
    });

    await expect(
      readWorkspaceFileAsBlob(
        readFileBytes,
        'exports',
        'application/octet-stream',
        {
          statFile,
        },
      ),
    ).rejects.toThrow('Directories cannot be opened');
    expect(readFileBytes).not.toHaveBeenCalled();
  });

  it('resolves parent path segments', () => {
    expect(normalizePath('src/foo/../bar.ts')).toBe('src/bar.ts');
    expect(normalizePath('/workspace/app/../app/src/./main.ts')).toBe(
      '/workspace/app/src/main.ts',
    );
    expect(normalizePath('../outside/file.ts')).toBe('../outside/file.ts');
  });

  it('prefers the artifact type from metadata', () => {
    const artifact = {
      kind: 'other',
      metadata: { artifactType: 'Diagram' },
    } as DaemonSessionArtifact;

    expect(getArtifactTypeLabel(artifact)).toBe('Diagram');
  });

  it('falls back to the artifact kind label without metadata', () => {
    const artifact = { kind: 'other' } as DaemonSessionArtifact;

    expect(getArtifactTypeLabel(artifact)).toBe('other');
  });

  it('detects safe raster image artifacts from MIME type or path', () => {
    expect(
      getArtifactImageMimeType({
        mimeType: 'image/webp; charset=binary',
      } as DaemonSessionArtifact),
    ).toBe('image/webp');
    expect(
      getArtifactImageMimeType({
        workspacePath: 'images/photo.JPG',
      } as DaemonSessionArtifact),
    ).toBe('image/jpeg');
    expect(
      getArtifactImageMimeType({
        mimeType: 'image/svg+xml',
        workspacePath: 'diagram.jpg',
      } as DaemonSessionArtifact),
    ).toBeUndefined();
    expect(
      getArtifactImageMimeType({
        mimeType: 'image/jpg',
      } as DaemonSessionArtifact),
    ).toBe('image/jpeg');
  });

  it('maps review downloads to HTML or Markdown by extension', () => {
    expect(getReviewDownloadMimeType('report.html')).toBe('text/html');
    expect(getReviewDownloadMimeType('report.htm')).toBe('text/html');
    expect(getReviewDownloadMimeType('REPORT.HTML')).toBe('text/html');
    expect(getReviewDownloadMimeType('notes.md')).toBe('text/markdown');
    expect(getReviewDownloadMimeType('notes.markdown')).toBe('text/markdown');
  });

  it('stops at the file size even when byte windows stay truncated', async () => {
    const statFile = vi.fn().mockResolvedValue({
      sizeBytes: 5,
      modifiedMs: 1,
    });
    const readFileBytes = vi
      .fn()
      .mockResolvedValueOnce({
        contentBase64: btoa('ab'),
        offset: 0,
        returnedBytes: 2,
        sizeBytes: 5,
        truncated: true,
      })
      .mockResolvedValueOnce({
        contentBase64: btoa('cde'),
        offset: 2,
        returnedBytes: 3,
        sizeBytes: 5,
        truncated: true,
      });

    const blob = await readWorkspaceFileAsBlob(
      readFileBytes,
      'photo.jpg',
      'image/jpeg',
      { statFile },
    );

    expect(blob).toMatchObject({ size: 5, type: 'image/jpeg' });
    expect(statFile).toHaveBeenCalledTimes(2);
    expect(readFileBytes).toHaveBeenNthCalledWith(1, 'photo.jpg', {
      offset: 0,
      maxBytes: 256 * 1024,
    });
    expect(readFileBytes).toHaveBeenNthCalledWith(2, 'photo.jpg', {
      offset: 2,
      maxBytes: 256 * 1024,
    });
  });

  it('stops reading image chunks after cancellation', async () => {
    let cancelled = false;
    const statFile = vi.fn().mockResolvedValue({
      sizeBytes: 5,
      modifiedMs: 1,
    });
    const readFileBytes = vi.fn().mockImplementation(async () => {
      cancelled = true;
      return {
        contentBase64: btoa('ab'),
        offset: 0,
        returnedBytes: 2,
        sizeBytes: 5,
      };
    });

    await expect(
      readWorkspaceFileAsBlob(readFileBytes, 'photo.jpg', 'image/jpeg', {
        statFile,
        isCancelled: () => cancelled,
      }),
    ).rejects.toThrow('cancelled');
    expect(readFileBytes).toHaveBeenCalledTimes(1);
  });

  it('rejects images larger than the configured preview limit', async () => {
    const statFile = vi.fn().mockResolvedValue({
      sizeBytes: 5,
      modifiedMs: 1,
    });
    const readFileBytes = vi.fn().mockResolvedValue({
      contentBase64: btoa('ab'),
      offset: 0,
      returnedBytes: 2,
      sizeBytes: 5,
    });

    await expect(
      readWorkspaceFileAsBlob(readFileBytes, 'photo.jpg', 'image/jpeg', {
        statFile,
        maxBytes: 4,
      }),
    ).rejects.toThrow('too large');
    expect(readFileBytes).not.toHaveBeenCalled();
  });

  it('downloads without host link interception and retains the URL until the browser can consume it', async () => {
    vi.useFakeTimers();
    const createObjectURL = vi.fn().mockReturnValue('blob:workspace-file');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL });
    const hostClick = vi.fn((event: Event) => event.preventDefault());
    window.addEventListener('click', hostClick);
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function (this: HTMLAnchorElement) {
        expect(this.isConnected).toBe(true);
        expect(this.href).toBe('blob:workspace-file');
        expect(
          this.dispatchEvent(
            new Event('click', { bubbles: true, cancelable: true }),
          ),
        ).toBe(true);
      });
    try {
      await downloadWorkspaceFile(
        {
          stat: vi.fn().mockResolvedValue({ sizeBytes: 2, modifiedMs: 1 }),
          readFileBytes: vi.fn().mockResolvedValue({
            contentBase64: btoa('ab'),
            offset: 0,
            returnedBytes: 2,
            sizeBytes: 2,
          }),
        },
        'reports/result.txt',
        'text/plain',
      );
      expect(click).toHaveBeenCalledOnce();
      expect(document.querySelector('a[download="result.txt"]')).toBeNull();
      expect(hostClick).not.toHaveBeenCalled();
      expect(revokeObjectURL).not.toHaveBeenCalled();
      vi.runAllTimers();
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:workspace-file');
    } finally {
      window.removeEventListener('click', hostClick);
      click.mockRestore();
      vi.useRealTimers();
    }
  });

  it('rejects downloads larger than the default Blob limit', async () => {
    const readFileBytes = vi.fn();
    const stat = vi.fn().mockResolvedValue({
      sizeBytes: 100 * 1024 * 1024 + 1,
      modifiedMs: 1,
    });

    await expect(
      downloadWorkspaceFile({ readFileBytes, stat }, 'video.mp4'),
    ).rejects.toThrow('too large');
    expect(readFileBytes).not.toHaveBeenCalled();
  });

  it('rejects chunks read across different file versions', async () => {
    const statFile = vi
      .fn()
      .mockResolvedValueOnce({ sizeBytes: 2, modifiedMs: 1 })
      .mockResolvedValueOnce({ sizeBytes: 2, modifiedMs: 2 });
    const readFileBytes = vi.fn().mockResolvedValue({
      contentBase64: btoa('ab'),
      offset: 0,
      returnedBytes: 2,
      sizeBytes: 2,
    });

    await expect(
      readWorkspaceFileAsBlob(readFileBytes, 'photo.jpg', 'image/jpeg', {
        statFile,
      }),
    ).rejects.toThrow('changed while loading');
    expect(statFile).toHaveBeenCalledTimes(2);
  });

  it('keeps user HTML inside an opaque child with a restrictive parent policy', () => {
    const title = 'Page "quoted" <title>';
    const output = artifactPreviewDocument(
      '<p>Hello</p><script>let n=0</script>',
      title,
    );
    const parent = new DOMParser().parseFromString(output, 'text/html');
    const child = parent.querySelector('iframe')!;
    expect(parent.querySelector('script')).toBeNull();
    expect(parent.querySelector('meta')?.content).toContain("frame-src 'none'");
    expect(child.title).toBe(title);
    expect(child.getAttribute('sandbox')).toBe('allow-scripts');
    expect(child.srcdoc).toContain('<p>Hello</p><script>let n=0</script>');
    expect(child.srcdoc).toContain("default-src 'none'");
  });

  it('injects preview CSP and strips unsafe metadata', () => {
    const wrapped = artifactPreviewDocument(
      `
      <html>
        <head>
          <meta http-equiv="Content-Security-Policy" content="default-src 'none'; report-uri https://example.com/report">
          <meta http-equiv="refresh" content="0; url=https://example.com">
        </head>
        <body>
          <noscript><meta http-equiv="refresh" content="0; url=https://example.com"></noscript>
          <p>Hello</p>
        </body>
      </html>
    `,
      'Preview',
    );
    const output = new DOMParser()
      .parseFromString(wrapped, 'text/html')
      .querySelector('iframe')!.srcdoc;

    expect(output).toContain('Content-Security-Policy');
    expect(output).toContain("default-src 'none'");
    expect(output).toContain("script-src 'unsafe-inline'");
    expect(output).not.toContain('report-uri');
    expect(output).not.toMatch(/http-equiv=["']?refresh/i);
    expect(output).not.toMatch(/<noscript\b/i);
    expect(output).toContain('<p>Hello</p>');
  });

  it('parses ordinary HTML only once', () => {
    const parse = vi.spyOn(DOMParser.prototype, 'parseFromString');
    try {
      const first = loadArtifactPreviewBody('<p>Hello</p>');
      expect(parse).toHaveBeenCalledTimes(1);

      // A remount or a localized title change must reuse the cached body.
      expect(loadArtifactPreviewBody('<p>Hello</p>')).toBe(first);
      expect(parse).toHaveBeenCalledTimes(1);
    } finally {
      parse.mockRestore();
    }
  });

  it('keeps an inlined export renderer under the offline preview policy', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const html = `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="script-src 'nonce-n'"><style nonce="n" id="transcript-stylesheet">.x{}</style></head><body><script nonce="n" id="transcript-document" type="application/json">{}</script><script nonce="n" id="transcript-renderer">window.rendered = true;</script></body></html>`;
    const child = new DOMParser().parseFromString(
      loadArtifactPreviewBody(html),
      'text/html',
    );
    expect(fetchMock).not.toHaveBeenCalled();
    expect(child.querySelectorAll('meta[http-equiv]')).toHaveLength(1);
    expect(child.querySelector('meta')!.content).toContain(
      "script-src 'unsafe-inline'",
    );
    expect(child.querySelector('#transcript-renderer')?.textContent).toBe(
      'window.rendered = true;',
    );
    expect(child.querySelector('#transcript-stylesheet')?.textContent).toBe(
      '.x{}',
    );
  });

  it('uses the same sanitization when DOMParser is unavailable', () => {
    const parser = new DOMParser();
    vi.stubGlobal('DOMParser', undefined);

    const wrapped = artifactPreviewDocument(
      `
      <meta http-equiv="Content-Security-Policy" content="report-uri https://example.com/report">
      <noscript><meta http-equiv="refresh" content="0; url=https://example.com"></noscript>
      <meta http-equiv="refresh" content="0; url=https://example.com">
      <p>Hello</p>
    `,
      'Preview',
    );
    const output = parser
      .parseFromString(wrapped, 'text/html')
      .querySelector('iframe')!.srcdoc;

    expect(output).toContain('Content-Security-Policy');
    expect(output).toContain("default-src 'none'");
    expect(output).toContain("script-src 'unsafe-inline'");
    expect(output).not.toContain('report-uri');
    expect(output).not.toMatch(/http-equiv=["']?refresh/i);
    expect(output).not.toMatch(/<noscript\b/i);
    expect(output).toContain('<p>Hello</p>');
  });

  it('matches DaemonHttpError and isSessionLevelNotFound semantics without importing daemon runtime classes', () => {
    const plainWithStatus = Object.assign(new Error('not daemon'), {
      status: 404,
      body: { code: 'session_not_found' },
    });
    const cases: Array<{ label: string; error: unknown; expected: boolean }> = [
      {
        label: 'session-level 404',
        error: new DaemonHttpError(404, { code: 'session_not_found' }, 'gone'),
        expected: true,
      },
      {
        label: 'session-level 404 with null toolCallId',
        error: new DaemonHttpError(
          404,
          { code: 'session_not_found', toolCallId: null },
          'gone',
        ),
        expected: true,
      },
      {
        label: 'subagent 404 with string toolCallId',
        error: new DaemonHttpError(
          404,
          { code: 'session_not_found', toolCallId: 'call-1' },
          'subagent gone',
        ),
        expected: false,
      },
      {
        label: 'non-404 status',
        error: new DaemonHttpError(500, { code: 'session_not_found' }, 'boom'),
        expected: false,
      },
      {
        label: 'different 404 code',
        error: new DaemonHttpError(
          404,
          { code: 'artifact_snapshot_unavailable' },
          'missing',
        ),
        expected: false,
      },
      {
        label: 'plain Error with status 404',
        error: plainWithStatus,
        expected: false,
      },
      {
        label: 'non-Error string',
        error: 'session_not_found',
        expected: false,
      },
    ];

    for (const entry of cases) {
      expect({
        label: entry.label,
        result: isSessionNotFoundArtifactError(entry.error),
      }).toEqual({ label: entry.label, result: entry.expected });
      expect({
        label: entry.label,
        result: isSessionNotFoundArtifactError(entry.error),
      }).toEqual({
        label: entry.label,
        result: isSessionLevelNotFound(entry.error),
      });
    }

    expect(
      readDaemonHttpErrorInfo(
        new DaemonHttpError(
          404,
          {
            code: 'artifact_snapshot_unavailable',
            message: 'snapshot evicted',
          },
          'fallback',
        ),
      ),
    ).toEqual({
      status: 404,
      code: 'artifact_snapshot_unavailable',
      message: 'snapshot evicted',
    });
    expect(
      isArtifactSnapshotUnavailableError(
        new DaemonHttpError(
          404,
          { code: 'artifact_snapshot_unavailable' },
          'missing',
        ),
      ),
    ).toBe(true);
    expect(readDaemonHttpErrorInfo(plainWithStatus)).toEqual({
      message: 'not daemon',
    });

    // Recognizes an error whose prototype chain is broken while preserving
    // `name === 'DaemonHttpError'` (intentionally diverges from
    // `isSessionLevelNotFound`, which uses `instanceof DaemonHttpError`).
    const foreignClassError = Object.assign(new Error('gone'), {
      name: 'DaemonHttpError',
      status: 404,
      body: { code: 'session_not_found' },
    });
    expect(isSessionNotFoundArtifactError(foreignClassError)).toBe(true);
    expect(readDaemonHttpErrorInfo(foreignClassError)).toEqual({
      status: 404,
      code: 'session_not_found',
      message: 'gone',
    });
  });
});

describe('createProviderArtifactDownloader', () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;
  let clickSpy: ReturnType<typeof vi.spyOn>;

  afterEach(() => {
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    clickSpy?.mockRestore();
  });

  it('keeps the provider receiver so a class-based host can read `this`', async () => {
    const createObjectURL = vi.fn(() => 'blob:stub');
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = vi.fn();
    clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    const receivers: unknown[] = [];

    class HostProvider implements WebShellArtifactsProvider {
      private readonly prefix = 'host:';

      async listArtifacts() {
        return { artifacts: [] };
      }

      async readArtifactContent(artifact: WebShellSessionArtifact) {
        receivers.push(this);
        return new Blob([`${this.prefix}${artifact.id}`]);
      }
    }

    const provider = new HostProvider();
    const download = createProviderArtifactDownloader(provider, 'sess-fb');
    await download?.({ id: 'a1', title: 'Report' } as WebShellSessionArtifact);

    expect(receivers).toEqual([provider]);
    expect(createObjectURL).toHaveBeenCalledTimes(1);
  });
});
