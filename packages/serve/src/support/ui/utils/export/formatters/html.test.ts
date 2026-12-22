import { describe, expect, it } from 'vitest';
import {
  EXPORT_TRANSCRIPT_DOCUMENT_MAX_SCHEMA_VERSION,
  EXPORT_TRANSCRIPT_RENDERER_VERSION,
} from '@qwen-code/web-templates';
import type { ExportSessionData } from '../types.js';
import * as exportTranscriptDocument from '../export-transcript-document.js';
import {
  injectDocumentIntoHtmlTemplate,
  renderExportTranscriptDocumentToHtml,
  toHtml,
  toHtmlAsync,
} from './html.js';

const { createExportTranscriptDocumentV1, createExportTranscriptDocumentV2 } =
  exportTranscriptDocument;

const sessionData: ExportSessionData = {
  sessionId: 'session-secret',
  startTime: '2026-08-16T00:00:00.000Z',
  messages: [],
  metadata: {
    sessionId: 'session-secret',
    startTime: '2026-08-16T00:00:00.000Z',
    exportTime: '2026-08-16T01:00:00.000Z',
    cwd: '/home/alice/project',
    gitRepo: 'qwen-code',
    gitBranch: 'feature/export',
    model: 'qwen-test',
    channel: 'cli',
    promptCount: 1,
    contextUsagePercent: 25,
    contextWindowSize: 128_000,
    totalTokens: 32_000,
    filesWritten: 1,
    linesAdded: 2,
    linesRemoved: 1,
    uniqueFiles: ['/home/alice/project/secret.ts'],
  },
};

const records = [
  {
    uuid: 'user-record',
    parentUuid: null,
    sessionId: 'session-secret',
    timestamp: '2026-08-16T00:00:00.000Z',
    cwd: '/home/alice/project',
    type: 'user',
    message: {
      role: 'user',
      parts: [{ text: 'Hello from the document exporter.' }],
    },
  },
];

describe('HTML export formatter', () => {
  it('uses the version-bound document renderer for the product export path', () => {
    const html = toHtml(sessionData, records);
    const secondHtml = toHtml(sessionData, records);
    const nonce = html.match(/script-src 'nonce-([^']+)'/)?.[1];
    const secondNonce = secondHtml.match(/script-src 'nonce-([^']+)'/)?.[1];
    expect(html).toContain('id="transcript-document"');
    expect(html).toContain(
      `"schemaVersion":${EXPORT_TRANSCRIPT_DOCUMENT_MAX_SCHEMA_VERSION}`,
    );
    expect(html).toContain('Hello from the document exporter.');
    expect(html).toContain("connect-src 'none'");
    expect(html).toMatch(/script-src 'nonce-[^']+';/);
    expect(html).toContain('id="transcript-stylesheet"');
    expect(html).toContain('id="transcript-renderer"');
    expect(EXPORT_TRANSCRIPT_RENDERER_VERSION).toMatch(
      /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?\+[a-f0-9]{16}$/,
    );
    expect(html.match(/<\/script>/gi)).toHaveLength(3);
    expect(html.match(/<\/style>/gi)).toHaveLength(2);
    const shell = html
      .replace(/(id="transcript-renderer">)[\s\S]*?(<\/script>)/, '$1$2')
      .replace(/(id="transcript-stylesheet">)[\s\S]*?(<\/style>)/, '$1$2');
    expect(shell.length).toBeLessThan(20_000);
    expect(shell).not.toMatch(/\s(?:src|href)="https?:/);
    expect(shell).not.toContain('integrity=');
    expect(shell).not.toContain('rel="stylesheet"');
    expect(shell).not.toContain('type="importmap"');
    expect(shell).not.toContain('type="module"');
    expect(html).not.toContain('id="chat-data"');
    expect(html).not.toContain('session-secret');
    expect(html).not.toContain('/home/alice');
    expect(html).not.toContain('__EXPORT_NONCE__');
    expect(nonce).toBeTruthy();
    expect(secondNonce).toBeTruthy();
    expect(secondNonce).not.toBe(nonce);
    expect(html).toContain(`nonce="${nonce}"`);
    expect(html.split(`nonce="${nonce}"`)).toHaveLength(6);
  });

  it('still renders a legacy V1 envelope', () => {
    const document = createExportTranscriptDocumentV1(records, sessionData, {
      rendererVersion: EXPORT_TRANSCRIPT_RENDERER_VERSION,
      exportedAt: '2026-08-16T01:00:00.000Z',
    });
    expect(renderExportTranscriptDocumentToHtml(document)).toContain(
      '"schemaVersion":1',
    );
  });

  it('fails closed when the product template loses its document slot', () => {
    expect(() => injectDocumentIntoHtmlTemplate('<html></html>', {})).toThrow(
      'Export HTML template is missing transcript-document.',
    );
  });

  it('fails closed when a document targets another renderer version', () => {
    const document = createExportTranscriptDocumentV1(records, sessionData, {
      rendererVersion: EXPORT_TRANSCRIPT_RENDERER_VERSION,
      exportedAt: '2026-08-16T01:00:00.000Z',
    });

    expect(() =>
      renderExportTranscriptDocumentToHtml({
        ...document,
        rendererVersion: '0.0.0-incompatible',
      }),
    ).toThrow('Export transcript renderer version mismatch.');
  });

  it('produces the exact same transcript document from toHtmlAsync as toHtml', async () => {
    const richRecords = [
      ...records,
      {
        uuid: 'a2',
        parentUuid: 'u1',
        sessionId: 'session-secret',
        timestamp: '2026-08-16T00:00:01.000Z',
        cwd: '/home/alice/project',
        type: 'assistant',
        message: {
          role: 'model',
          parts: [
            {
              text: 'Check [docs](https://example.com/guide?token=secret) at /home/alice/file.ts\n```ts\nconst ok = true;\n```',
            },
          ],
        },
      },
    ];
    const extractDoc = (html: string): string => {
      const match = html.match(
        /<script[^>]*id="transcript-document"[^>]*>([\s\S]*?)<\/script>/,
      );
      expect(match?.[1]).toBeTruthy();
      return match![1]!;
    };

    const syncHtml = toHtml(sessionData, richRecords);
    const asyncHtml = await toHtmlAsync(sessionData, richRecords);

    expect(extractDoc(asyncHtml)).toBe(extractDoc(syncHtml));
    expect(asyncHtml).not.toContain('/home/alice');
    expect(asyncHtml).not.toContain('token=secret');
  });

  it('still validates tampered documents passed directly to renderExportTranscriptDocumentToHtml', () => {
    const document = createExportTranscriptDocumentV2(records, sessionData, {
      rendererVersion: EXPORT_TRANSCRIPT_RENDERER_VERSION,
      exportedAt: '2026-08-16T01:00:00.000Z',
    });

    expect(() =>
      renderExportTranscriptDocumentToHtml({
        ...document,
        blocks: [
          {
            ...document.blocks[0]!,
            kind: 'user',
            text: 'Leak /home/alice/secret.txt',
          },
        ],
      }),
    ).toThrow('home_path_forbidden');

    expect(() =>
      renderExportTranscriptDocumentToHtml({
        ...document,
        blocks: [
          {
            ...document.blocks[0]!,
            kind: 'user',
            text: '[bad](javascript:alert(1))',
          },
        ],
      }),
    ).toThrow('invalid_markdown_url');
  });

  it('keeps sync/async envelope fitting byte-identical and slices the fit probes', async () => {
    // Escape-dense text (`<` inflates 6x under script-data escaping) pushes the
    // serialized envelope past maxEnvelopeBytes so the binary-search fit runs.
    // An under/over yield-count differential cannot isolate the fit: fitting
    // truncates blocks, which removes downstream steps from the over-budget run.
    // Instead measure the largest event-loop gap directly — sliced fitting keeps
    // each gap near one serialization probe, while draining the fit synchronously
    // chains ~10 whole-document probes into a single multi-second gap.
    const buildRecords = (textLength: number) =>
      Array.from({ length: 60 }, (_, index) => ({
        uuid: `over-${index}`,
        parentUuid: index === 0 ? null : `over-${index - 1}`,
        sessionId: 'session-secret',
        timestamp: '2026-08-16T00:00:00.000Z',
        cwd: '/home/alice/project',
        type: 'user',
        message: { role: 'user', parts: [{ text: '<'.repeat(textLength) }] },
      }));
    const extractPayload = (html: string): string => {
      const match = html.match(
        /<script[^>]*id="transcript-document"[^>]*>([\s\S]*?)<\/script>/,
      );
      expect(match?.[1]).toBeTruthy();
      return match![1]!;
    };
    const maxEnvelopeBytes =
      exportTranscriptDocument.EXPORT_TRANSCRIPT_LIMITS_V1.maxEnvelopeBytes;
    const overRecords = buildRecords(100_000);

    let maxGap = 0;
    let last = performance.now();
    const heartbeat = setInterval(() => {
      const now = performance.now();
      const gap = now - last - 10;
      if (gap > maxGap) maxGap = gap;
      last = now;
    }, 10);
    const startedAt = performance.now();
    let asyncHtml: string;
    try {
      asyncHtml = await toHtmlAsync(sessionData, overRecords);
    } finally {
      clearInterval(heartbeat);
    }
    const totalMs = performance.now() - startedAt;
    // Sliced: the longest stall is one probe, a small fraction of the export.
    // Unsliced fit: the chained probes dominate the whole call.
    expect(maxGap).toBeLessThan(totalMs / 2);

    const syncHtml = toHtml(sessionData, overRecords);
    const syncPayload = extractPayload(syncHtml);
    const asyncPayload = extractPayload(asyncHtml);
    expect(asyncPayload).toBe(syncPayload);
    const syncDoc = JSON.parse(syncPayload);
    expect(JSON.parse(asyncPayload)).toEqual(syncDoc);
    expect(syncDoc.metadata.truncated).toBe(true);
    expect(syncDoc.metadata.complete).toBe(false);
    expect(Buffer.byteLength(asyncPayload, 'utf8')).toBeLessThanOrEqual(
      maxEnvelopeBytes,
    );
  }, 120_000);
});
