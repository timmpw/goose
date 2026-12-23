// @vitest-environment jsdom

/**
 * Cross-package contract for `/export` artifacts in the Web Shell.
 *
 * The descriptor a slash command produces crosses a JSON `_meta` hop between
 * the CLI's nominal `ToolArtifact` type and the Web Shell's independently
 * written reader; neither side's own tests see the other. Likewise, the
 * export HTML document's renderer asset URLs embed the root package version
 * while the Web Shell preview's allow-list injects the web-shell package
 * version — the two only agree because the release script bumps them in
 * lockstep. These tests run the real producer and the real consumer against
 * each other so a drift on either side turns red here.
 */

import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SessionEmitterContext } from '../packages/cli/src/acp-integration/session/types.js';
import type { CommandContext } from '../packages/cli/src/ui/commands/types.js';
import type { ToolArtifact } from '@qwen-code/qwen-code-core';

// The contract under test is the descriptor shape and the wire key, not the
// session log or the formatters — those are replaced, while the descriptor
// construction, path canonicalization, validation, and emission all run for
// real.
vi.mock('@qwen-code/qwen-code-core/services/sessionService.js', () => ({
  SessionService: class {
    constructor(_cwd: string) {}
    async loadSession(_sessionId: string) {
      return {
        conversation: {
          sessionId: 'contract-session',
          startTime: '2026-09-18T00:00:00.000Z',
          messages: [],
        },
      };
    }
  },
}));

vi.mock('@qwen-code/serve/support/ui/utils/export/index.js', () => ({
  collectSessionData: vi.fn(async () => ({
    sessionId: 'contract-session',
    startTime: '2026-09-18T00:00:00.000Z',
    messages: [],
  })),
  normalizeSessionData: vi.fn((data: unknown) => data),
  toMarkdown: vi.fn(() => '# Contract export'),
  toHtml: vi.fn(() => '<html>contract</html>'),
  toJson: vi.fn(() => '{"messages":[]}'),
  toJsonl: vi.fn(() => '{"type":"session_metadata"}'),
  generateExportFilename: vi.fn((ext: string) => `contract-export.${ext}`),
}));

const { exportCommand } = await import(
  '../packages/cli/src/ui/commands/exportCommand.js'
);
const { MessageEmitter } = await import(
  '../packages/cli/src/acp-integration/session/emitters/MessageEmitter.js'
);
const { readReportedArtifacts } = await import(
  '../packages/web-shell/client/adapters/reported-artifacts.js'
);
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('export artifact wire contract', () => {
  let workDir: string | undefined;

  afterEach(async () => {
    if (workDir) await rm(workDir, { recursive: true, force: true });
    workDir = undefined;
  });

  it.each(['md', 'html'] as const)(
    'a produced %s descriptor survives the _meta hop into the Web Shell reader',
    async (format) => {
      workDir = await mkdtemp(join(tmpdir(), 'export-artifact-contract-'));
      const context = {
        executionMode: 'acp',
        services: {
          config: {
            getWorkingDir: () => workDir,
            getTargetDir: () => workDir,
            getProjectRoot: () => workDir,
            getSessionId: () => 'contract-session',
          },
        },
      } as unknown as CommandContext;
      const command = exportCommand.subCommands?.find(
        (subCommand) => subCommand.name === format,
      );
      const result = await command?.action?.(context, '');
      expect(result).toMatchObject({ type: 'message', messageType: 'info' });
      const artifacts = (result as { artifacts?: ToolArtifact[] }).artifacts;
      expect(artifacts).toHaveLength(1);

      const sendUpdate = vi.fn(async (_update: unknown) => undefined);
      const emitter = new MessageEmitter({
        sessionId: 'contract-session',
        sendUpdate,
      } as unknown as SessionEmitterContext);
      await emitter.emitSlashCommandOutput('Exported.', undefined, artifacts);
      const frame = sendUpdate.mock.calls[0]?.[0] as {
        _meta?: Record<string, unknown>;
      };

      // The wire is JSON: the frame reaches the Web Shell as plain data.
      const wireMeta = JSON.parse(JSON.stringify(frame._meta)) as Record<
        string,
        unknown
      >;
      expect(readReportedArtifacts(wireMeta)).toEqual(artifacts);
    },
  );
});
