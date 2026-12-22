/**
 * @license
 * Copyright 2025 Qwen Team
 * SPDX-License-Identifier: Apache-2.0
 */

import './__tests__/acp-agent-mocks.js';
import {
  makeConfig,
  mockArgv,
  capturedAgentFactory,
  mockConnectionState,
} from './__tests__/acp-reload-fixture.js';
import { describe, it, expect, vi } from 'vitest';
import { runAcpAgent } from './acpAgent.js';
import type { LoadedSettings } from '@qwen-code/settings/config/settings.js';
import { APPROVAL_MODES, type Config } from '@qwen-code/qwen-code-core';
import { loadSettings } from '@qwen-code/settings/config/settings.js';
import { loadCliConfig } from '../config/config.js';
import { Session, buildAvailableCommandsSnapshot } from './session/Session.js';
import { SERVE_CONTROL_EXT_METHODS } from '@qwen-code/acp-bridge/status';
import {
  resolveOutputLanguageOrPreserveAuto,
  updateOutputLanguageFile,
  writeOutputLanguageAndRegisterPath,
} from '@qwen-code/serve/support/i18n/languageUtils.js';

describe('sessionLanguage multi-session propagation', () => {
  it('propagates language write and refresh to all sessions with varying paths', async () => {
    const cfgA = makeConfig({
      getSessionId: vi.fn().mockReturnValue('s-a'),
      getOutputLanguageFilePath: vi
        .fn()
        .mockReturnValue('/proj-a/.10router/output-language.md'),
    });
    const cfgB = makeConfig({
      getSessionId: vi.fn().mockReturnValue('s-b'),
      getOutputLanguageFilePath: vi
        .fn()
        .mockReturnValue('/proj-b/.10router/output-language.md'),
    });
    const cfgC = makeConfig({
      getSessionId: vi.fn().mockReturnValue('s-c'),
      getOutputLanguageFilePath: vi.fn().mockReturnValue(undefined),
    });

    const sessionConfigs = [cfgA, cfgB, cfgC];
    let sessionIdx = 0;

    vi.mocked(loadSettings).mockReturnValue({
      merged: { mcpServers: {} },
      getSystemHooks: vi.fn().mockReturnValue(undefined),
      getUserHooks: vi.fn().mockReturnValue({}),
      getProjectHooks: vi.fn().mockReturnValue({}),
    } as unknown as LoadedSettings);

    vi.mocked(loadCliConfig).mockImplementation(
      async () => sessionConfigs[sessionIdx]! as unknown as Config,
    );

    vi.mocked(Session).mockImplementation(() => {
      const cfg = sessionConfigs[sessionIdx]!;
      const id = (cfg.getSessionId as ReturnType<typeof vi.fn>)();
      const mock = {
        getDefaultReasoningConfig: vi.fn(),
        getId: vi.fn().mockReturnValue(id),
        shouldHintAskUserQuestionRestore: vi.fn().mockReturnValue(false),
        getConfig: vi.fn().mockReturnValue(cfg),
        sendAvailableCommandsUpdate: vi.fn().mockResolvedValue(undefined),
        installMods: vi.fn(),
        startCronScheduler: vi.fn(),
        dispose: vi.fn(),
        takeQueuedPeerDeliveries: () => [],
      };
      sessionIdx++;
      return mock as unknown as InstanceType<typeof Session>;
    });

    vi.mocked(buildAvailableCommandsSnapshot).mockResolvedValue({
      availableCommands: [],
      availableSkills: [],
    });

    const bootConfig = makeConfig();
    const agentPromise = runAcpAgent(
      bootConfig as unknown as Config,
      { merged: { mcpServers: {} } } as unknown as LoadedSettings,
      mockArgv,
    );
    await vi.waitFor(() => expect(capturedAgentFactory).toBeDefined());

    const agent = capturedAgentFactory!({
      get closed() {
        return mockConnectionState.promise;
      },
    });

    await agent.newSession({ cwd: '/proj-a', mcpServers: [] });
    await agent.newSession({ cwd: '/proj-b', mcpServers: [] });
    await agent.newSession({ cwd: '/proj-c', mcpServers: [] });

    vi.mocked(updateOutputLanguageFile).mockClear();
    vi.mocked(writeOutputLanguageAndRegisterPath).mockClear();

    await agent.extMethod('qwen/control/session/language', {
      sessionId: 's-a',
      language: 'zh',
      syncOutputLanguage: true,
    });

    // Session A (initiator): writeOutputLanguageAndRegisterPath called
    expect(writeOutputLanguageAndRegisterPath).toHaveBeenCalledWith('zh', cfgA);

    // Session B (different project path): updateOutputLanguageFile called
    expect(updateOutputLanguageFile).toHaveBeenCalledWith(
      'zh',
      '/proj-b/.10router/output-language.md',
    );

    // Session C (no path): writeOutputLanguageAndRegisterPath called
    expect(writeOutputLanguageAndRegisterPath).toHaveBeenCalledWith('zh', cfgC);

    // All sessions refreshed
    expect(cfgA.refreshHierarchicalMemory).toHaveBeenCalled();
    expect(cfgB.refreshHierarchicalMemory).toHaveBeenCalled();
    expect(cfgC.refreshHierarchicalMemory).toHaveBeenCalled();

    // All sessions' system instruction refreshed
    expect(cfgA.getLlmClient().refreshSystemInstruction).toHaveBeenCalled();
    expect(cfgB.getLlmClient().refreshSystemInstruction).toHaveBeenCalled();
    expect(cfgC.getLlmClient().refreshSystemInstruction).toHaveBeenCalled();

    // Session C registered the global path
    expect(cfgC.setOutputLanguageFilePath).toHaveBeenCalled();

    mockConnectionState.resolve();
    await agentPromise;
  });

  it('preserves auto output language when syncing across sessions', async () => {
    const cfgA = makeConfig({
      getSessionId: vi.fn().mockReturnValue('s-a'),
      getOutputLanguageFilePath: vi
        .fn()
        .mockReturnValue('/proj-a/.10router/output-language.md'),
    });
    const cfgB = makeConfig({
      getSessionId: vi.fn().mockReturnValue('s-b'),
      getOutputLanguageFilePath: vi
        .fn()
        .mockReturnValue('/proj-b/.10router/output-language.md'),
    });

    const sessionConfigs = [cfgA, cfgB];
    let sessionIdx = 0;

    vi.mocked(loadSettings).mockReturnValue({
      merged: { mcpServers: {} },
      getSystemHooks: vi.fn().mockReturnValue(undefined),
      getUserHooks: vi.fn().mockReturnValue({}),
      getProjectHooks: vi.fn().mockReturnValue({}),
    } as unknown as LoadedSettings);

    vi.mocked(loadCliConfig).mockImplementation(async () => {
      const cfg = sessionConfigs[sessionIdx] ?? cfgB;
      return cfg as unknown as Config;
    });

    vi.mocked(Session).mockImplementation(() => {
      const cfg = sessionConfigs[sessionIdx] ?? cfgB;
      const id = (cfg.getSessionId as ReturnType<typeof vi.fn>)();
      const mock = {
        getDefaultReasoningConfig: vi.fn(),
        getId: vi.fn().mockReturnValue(id),
        shouldHintAskUserQuestionRestore: vi.fn().mockReturnValue(false),
        getConfig: vi.fn().mockReturnValue(cfg),
        sendAvailableCommandsUpdate: vi.fn().mockResolvedValue(undefined),
        installMods: vi.fn(),
        startCronScheduler: vi.fn(),
        dispose: vi.fn(),
        takeQueuedPeerDeliveries: () => [],
      };
      sessionIdx++;
      return mock as unknown as InstanceType<typeof Session>;
    });

    vi.mocked(buildAvailableCommandsSnapshot).mockResolvedValue({
      availableCommands: [],
      availableSkills: [],
    });

    const agentPromise = runAcpAgent(
      makeConfig() as unknown as Config,
      { merged: { mcpServers: {} } } as unknown as LoadedSettings,
      mockArgv,
    );
    await vi.waitFor(() => expect(capturedAgentFactory).toBeDefined());

    const agent = capturedAgentFactory!({
      get closed() {
        return mockConnectionState.promise;
      },
    });

    await agent.newSession({ cwd: '/proj-a', mcpServers: [] });
    await agent.newSession({ cwd: '/proj-b', mcpServers: [] });

    vi.mocked(resolveOutputLanguageOrPreserveAuto).mockClear();
    vi.mocked(updateOutputLanguageFile).mockClear();
    vi.mocked(writeOutputLanguageAndRegisterPath).mockClear();

    const result = await agent.extMethod('qwen/control/session/language', {
      sessionId: 's-a',
      language: 'auto',
      syncOutputLanguage: true,
    });

    expect(writeOutputLanguageAndRegisterPath).toHaveBeenCalledWith(
      'auto',
      cfgA,
    );
    expect(updateOutputLanguageFile).toHaveBeenCalledWith(
      'auto',
      '/proj-b/.10router/output-language.md',
    );
    expect(resolveOutputLanguageOrPreserveAuto).toHaveBeenCalledWith('auto');
    expect(result).toMatchObject({ outputLanguage: 'auto' });

    mockConnectionState.resolve();
    await agentPromise;
  });

  it('still refreshes sessions when a file write fails', async () => {
    const cfgOk = makeConfig({
      getSessionId: vi.fn().mockReturnValue('s-ok'),
      getOutputLanguageFilePath: vi.fn().mockReturnValue(undefined),
    });
    const cfgFail = makeConfig({
      getSessionId: vi.fn().mockReturnValue('s-fail'),
      getOutputLanguageFilePath: vi
        .fn()
        .mockReturnValue('/readonly/.10router/output-language.md'),
    });

    const sessionConfigs = [cfgOk, cfgFail];
    let sessionIdx = 0;

    vi.mocked(loadSettings).mockReturnValue({
      merged: { mcpServers: {} },
      getSystemHooks: vi.fn().mockReturnValue(undefined),
      getUserHooks: vi.fn().mockReturnValue({}),
      getProjectHooks: vi.fn().mockReturnValue({}),
    } as unknown as LoadedSettings);
    vi.mocked(loadCliConfig).mockImplementation(
      async () => sessionConfigs[sessionIdx]! as unknown as Config,
    );
    vi.mocked(Session).mockImplementation(() => {
      const cfg = sessionConfigs[sessionIdx]!;
      const id = (cfg.getSessionId as ReturnType<typeof vi.fn>)();
      sessionIdx++;
      return {
        getDefaultReasoningConfig: vi.fn(),
        getId: vi.fn().mockReturnValue(id),
        shouldHintAskUserQuestionRestore: vi.fn().mockReturnValue(false),
        getConfig: vi.fn().mockReturnValue(cfg),
        sendAvailableCommandsUpdate: vi.fn().mockResolvedValue(undefined),
        installMods: vi.fn(),
        startCronScheduler: vi.fn(),
        dispose: vi.fn(),
        takeQueuedPeerDeliveries: () => [],
      } as unknown as InstanceType<typeof Session>;
    });
    vi.mocked(buildAvailableCommandsSnapshot).mockResolvedValue({
      availableCommands: [],
      availableSkills: [],
    });

    const bootConfig = makeConfig();
    const agentPromise = runAcpAgent(
      bootConfig as unknown as Config,
      { merged: { mcpServers: {} } } as unknown as LoadedSettings,
      mockArgv,
    );
    await vi.waitFor(() => expect(capturedAgentFactory).toBeDefined());
    const agent = capturedAgentFactory!({
      get closed() {
        return mockConnectionState.promise;
      },
    });

    await agent.newSession({ cwd: '/ok', mcpServers: [] });
    await agent.newSession({ cwd: '/readonly', mcpServers: [] });

    // Make writes for cfgFail's path throw
    vi.mocked(updateOutputLanguageFile).mockImplementation(
      (_value: string, path?: string) => {
        if (path === '/readonly/.10router/output-language.md') {
          throw new Error('EACCES');
        }
      },
    );

    await agent.extMethod('qwen/control/session/language', {
      sessionId: 's-ok',
      language: 'zh',
      syncOutputLanguage: true,
    });

    // Both sessions still refreshed despite cfgFail's write failure
    expect(cfgOk.refreshHierarchicalMemory).toHaveBeenCalled();
    expect(cfgFail.refreshHierarchicalMemory).toHaveBeenCalled();
    expect(cfgFail.getLlmClient().refreshSystemInstruction).toHaveBeenCalled();

    mockConnectionState.resolve();
    await agentPromise;
  });

  it('clears removed providerProtocol mappings and refreshes auth on workspace reload', async () => {
    let providerConfig = {
      idealab: [
        {
          id: 'qwen3',
          name: 'Qwen 3',
          baseUrl: 'https://idealab.example/v1',
        },
      ],
    };
    let mergedSettings: Record<string, unknown> = {
      modelProviders: providerConfig,
      providerProtocol: { idealab: 'openai' },
    };
    const settings = {
      get merged() {
        return mergedSettings;
      },
      reloadScopeFromDisk: vi.fn(() => {
        mergedSettings = { ...mergedSettings, modelProviders: providerConfig };
      }),
      getSystemHooks: vi.fn().mockReturnValue(undefined),
      getUserHooks: vi.fn().mockReturnValue({}),
      getProjectHooks: vi.fn().mockReturnValue({}),
    } as unknown as LoadedSettings;
    let hooksDisabled = false;
    const setDisableAllHooks = vi.fn(async (value: boolean) => {
      hooksDisabled = value;
    });
    const cfg = makeConfig({
      getSessionId: vi.fn().mockReturnValue('s-reload'),
      getAuthType: vi.fn().mockReturnValue('openai'),
      getDisableAllHooks: vi.fn(() => hooksDisabled),
      setDisableAllHooks,
      isSessionWorkflowEnabled: vi.fn().mockReturnValue(false),
      setApprovalMode: vi.fn(),
      applyGeneratedUiSetting: vi.fn().mockResolvedValue({
        changed: false,
        restartRequired: false,
      }),
    });
    const reloadReasoningSelection = vi.fn();
    const getSessionReasoningSelection = vi.fn().mockReturnValue('default');

    vi.mocked(loadSettings).mockReturnValue(settings);
    vi.mocked(loadCliConfig).mockResolvedValue(cfg as unknown as Config);
    vi.mocked(Session).mockImplementation(
      () =>
        ({
          getDefaultReasoningConfig: vi.fn(),
          getId: vi.fn().mockReturnValue('s-reload'),
          shouldHintAskUserQuestionRestore: vi.fn().mockReturnValue(false),
          getConfig: vi.fn().mockReturnValue(cfg),
          isIdle: vi.fn().mockReturnValue(true),
          reloadReasoningSelection,
          getSessionReasoningSelection,
          sendAvailableCommandsUpdate: vi.fn().mockResolvedValue(undefined),
          installMods: vi.fn(),
          startCronScheduler: vi.fn(),
          dispose: vi.fn(),
          takeQueuedPeerDeliveries: () => [],
        }) as unknown as InstanceType<typeof Session>,
    );
    vi.mocked(buildAvailableCommandsSnapshot).mockResolvedValue({
      availableCommands: [],
      availableSkills: [],
    });

    const setBootstrapDisableAllHooks = vi.fn();
    const bootstrapConfig = makeConfig({
      setDisableAllHooks: setBootstrapDisableAllHooks,
    });
    const agentPromise = runAcpAgent(
      bootstrapConfig as unknown as Config,
      settings,
      mockArgv,
    );
    await vi.waitFor(() => expect(capturedAgentFactory).toBeDefined());
    const agent = capturedAgentFactory!({
      get closed() {
        return mockConnectionState.promise;
      },
    });

    await agent.newSession({ cwd: '/reload', mcpServers: [] });
    mergedSettings = { disableAllHooks: true };
    await agent.extMethod(SERVE_CONTROL_EXT_METHODS.workspaceReload, {});
    expect(setDisableAllHooks).toHaveBeenCalledWith(true);
    expect(setBootstrapDisableAllHooks).toHaveBeenCalledWith(true);

    providerConfig = {
      idealab: [{ ...providerConfig.idealab[0]!, id: 'qwen-next' }],
    };
    mergedSettings = { modelProviders: providerConfig, disableAllHooks: false };
    vi.mocked(cfg.refreshAuth).mockClear();
    vi.mocked(cfg.reloadModelProvidersConfig).mockClear();
    vi.mocked(getSessionReasoningSelection).mockClear();
    vi.mocked(reloadReasoningSelection).mockClear();
    await agent.extMethod(SERVE_CONTROL_EXT_METHODS.workspaceReload, {});

    expect(cfg.reloadModelProvidersConfig).toHaveBeenCalledWith(
      providerConfig,
      {},
    );
    expect(cfg.refreshAuth).toHaveBeenCalledWith('openai', undefined);
    expect(getSessionReasoningSelection).toHaveBeenCalledOnce();
    expect(reloadReasoningSelection).toHaveBeenCalledOnce();
    expect(cfg.getDisableAllHooks()).toBe(false);
    mockConnectionState.resolve();
    await agentPromise;
  });

  it('clears plan state when workspace reload changes approval mode', async () => {
    let mergedSettings: Record<string, unknown> = {
      tools: { approvalMode: 'default' },
    };
    let nextMode = 'plan';
    const settings = {
      get merged() {
        return mergedSettings;
      },
      reloadScopeFromDisk: vi.fn(() => {
        mergedSettings = { tools: { approvalMode: nextMode } };
      }),
      getSystemHooks: vi.fn().mockReturnValue(undefined),
      getUserHooks: vi.fn().mockReturnValue({}),
      getProjectHooks: vi.fn().mockReturnValue({}),
    } as unknown as LoadedSettings;
    let approvalMode = 'default';
    const cfg = makeConfig({
      getSessionId: vi.fn().mockReturnValue('s-plan-reload'),
      getApprovalMode: vi.fn(() => approvalMode),
      setApprovalMode: vi.fn((mode: string) => {
        approvalMode = mode;
      }),
      setDisabledTools: vi.fn(),
      // The reload re-derivation applies the Session Workflow gate to live
      // sessions unconditionally; report the (unchanged) effective gate so
      // the per-session no-op check skips this session and the approval-mode
      // clear below stays the only plan-revision clear.
      isSessionWorkflowEnabled: vi.fn().mockReturnValue(false),
    });
    const clearActiveTodoPlanRevision = vi.fn();
    const clearTodoStopGuardTrust = vi.fn();

    vi.mocked(loadSettings).mockReturnValue(settings);
    vi.mocked(loadCliConfig).mockResolvedValue(cfg as unknown as Config);
    vi.mocked(Session).mockImplementation(
      () =>
        ({
          getDefaultReasoningConfig: vi.fn(),
          getId: vi.fn().mockReturnValue('s-plan-reload'),
          shouldHintAskUserQuestionRestore: vi.fn().mockReturnValue(false),
          getConfig: vi.fn().mockReturnValue(cfg),
          isIdle: vi.fn().mockReturnValue(true),
          clearActiveTodoPlanRevision,
          clearTodoStopGuardTrust,
          sendAvailableCommandsUpdate: vi.fn().mockResolvedValue(undefined),
          installMods: vi.fn(),
          startCronScheduler: vi.fn(),
          dispose: vi.fn(),
          takeQueuedPeerDeliveries: () => [],
        }) as unknown as InstanceType<typeof Session>,
    );
    vi.mocked(buildAvailableCommandsSnapshot).mockResolvedValue({
      availableCommands: [],
      availableSkills: [],
    });

    const agentPromise = runAcpAgent(
      makeConfig() as unknown as Config,
      settings,
      mockArgv,
    );
    await vi.waitFor(() => expect(capturedAgentFactory).toBeDefined());
    const agent = capturedAgentFactory!({
      get closed() {
        return mockConnectionState.promise;
      },
    });

    await agent.newSession({ cwd: '/reload', mcpServers: [] });
    mergedSettings = { tools: { approvalMode: 'default' } };
    vi.mocked(
      (cfg as typeof cfg & { setApprovalMode: ReturnType<typeof vi.fn> })
        .setApprovalMode,
    ).mockClear();
    const approvalModes = APPROVAL_MODES as unknown as string[];
    const originalApprovalModes = [...approvalModes];
    approvalModes.splice(0, approvalModes.length, 'default', 'plan');
    try {
      const result = await agent.extMethod(
        SERVE_CONTROL_EXT_METHODS.workspaceReload,
        {},
      );

      expect(result).toMatchObject({ sessionsRefreshed: ['s-plan-reload'] });
      expect(
        (cfg as typeof cfg & { setApprovalMode: ReturnType<typeof vi.fn> })
          .setApprovalMode,
      ).toHaveBeenCalledWith('plan');
      expect(clearActiveTodoPlanRevision).toHaveBeenCalledOnce();
      expect(clearTodoStopGuardTrust).toHaveBeenCalledOnce();

      nextMode = 'default';
      await agent.extMethod(SERVE_CONTROL_EXT_METHODS.workspaceReload, {});
      expect(
        (cfg as typeof cfg & { setApprovalMode: ReturnType<typeof vi.fn> })
          .setApprovalMode,
      ).toHaveBeenLastCalledWith('default');
      expect(clearActiveTodoPlanRevision).toHaveBeenCalledTimes(2);
      expect(clearTodoStopGuardTrust).toHaveBeenCalledOnce();
    } finally {
      approvalModes.splice(0, approvalModes.length, ...originalApprovalModes);
    }

    mockConnectionState.resolve();
    await agentPromise;
  });

  it('re-derives the Session Workflow gate when workspace reload flips it', async () => {
    let mergedSettings: Record<string, unknown> = {
      experimental: { sessionWorkflow: false },
    };
    let nextEnabled = true;
    const settings = {
      get merged() {
        return mergedSettings;
      },
      reloadScopeFromDisk: vi.fn(() => {
        mergedSettings = { experimental: { sessionWorkflow: nextEnabled } };
      }),
      getSystemHooks: vi.fn().mockReturnValue(undefined),
      getUserHooks: vi.fn().mockReturnValue({}),
      getProjectHooks: vi.fn().mockReturnValue({}),
    } as unknown as LoadedSettings;
    let installedProvider: (() => boolean) | undefined;
    const setSessionWorkflowEnabledProvider = vi.fn(
      (provider?: () => boolean) => {
        installedProvider = provider;
      },
    );
    const cfg = makeConfig({
      getSessionId: vi.fn().mockReturnValue('s-workflow-reload'),
      setSessionWorkflowEnabledProvider,
      // The reload's no-op decision lives inside
      // applySessionWorkflowOverrideToLiveSessions, which reads each
      // session's effective gate. The session captured gate-off at
      // construction and its own settings view is never reloaded here.
      isSessionWorkflowEnabled: vi.fn(() => installedProvider?.() ?? false),
    });
    const clearActiveTodoPlanRevision = vi.fn();

    vi.mocked(loadSettings).mockReturnValue(settings);
    vi.mocked(loadCliConfig).mockResolvedValue(cfg as unknown as Config);
    vi.mocked(Session).mockImplementation(
      () =>
        ({
          getDefaultReasoningConfig: vi.fn(),
          getId: vi.fn().mockReturnValue('s-workflow-reload'),
          getConfig: vi.fn().mockReturnValue(cfg),
          isIdle: vi.fn().mockReturnValue(true),
          clearActiveTodoPlanRevision,
          clearTodoStopGuardTrust: vi.fn(),
          sendAvailableCommandsUpdate: vi.fn().mockResolvedValue(undefined),
          installMods: vi.fn(),
          startCronScheduler: vi.fn(),
          dispose: vi.fn(),
          takeQueuedPeerDeliveries: () => [],
        }) as unknown as InstanceType<typeof Session>,
    );
    vi.mocked(buildAvailableCommandsSnapshot).mockResolvedValue({
      availableCommands: [],
      availableSkills: [],
    });

    const agentPromise = runAcpAgent(
      makeConfig() as unknown as Config,
      settings,
      mockArgv,
    );
    await vi.waitFor(() => expect(capturedAgentFactory).toBeDefined());
    const agent = capturedAgentFactory!({
      get closed() {
        return mockConnectionState.promise;
      },
    });

    await agent.newSession({ cwd: '/reload', mcpServers: [] });
    // The override starts undefined, so session creation installs no provider;
    // the first provider install must come from the reload below.
    expect(setSessionWorkflowEnabledProvider).not.toHaveBeenCalled();

    await agent.extMethod(SERVE_CONTROL_EXT_METHODS.workspaceReload, {});

    // The gate must track the reloaded file: the provider installed on the
    // live session now reads true, and the stale plan revision is cleared.
    const provider = setSessionWorkflowEnabledProvider.mock.calls.at(-1)?.[0];
    expect(provider?.()).toBe(true);
    expect(clearActiveTodoPlanRevision).toHaveBeenCalled();

    // A no-op reload (file unchanged) must not re-pin the provider.
    setSessionWorkflowEnabledProvider.mockClear();
    clearActiveTodoPlanRevision.mockClear();
    await agent.extMethod(SERVE_CONTROL_EXT_METHODS.workspaceReload, {});
    expect(setSessionWorkflowEnabledProvider).not.toHaveBeenCalled();
    expect(clearActiveTodoPlanRevision).not.toHaveBeenCalled();

    // A disk state that contradicts a UI-pinned override must also win: pin
    // the override to true via the UI write path while the file says false.
    nextEnabled = false;
    await agent.extMethod(SERVE_CONTROL_EXT_METHODS.workspaceReload, {});
    expect(setSessionWorkflowEnabledProvider.mock.calls.at(-1)?.[0]?.()).toBe(
      false,
    );
    setSessionWorkflowEnabledProvider.mockClear();
    await agent.extMethod(SERVE_CONTROL_EXT_METHODS.workspaceSessionWorkflow, {
      enabled: true,
    });
    expect(setSessionWorkflowEnabledProvider.mock.calls.at(-1)?.[0]?.()).toBe(
      true,
    );
    setSessionWorkflowEnabledProvider.mockClear();
    nextEnabled = false;
    await agent.extMethod(SERVE_CONTROL_EXT_METHODS.workspaceReload, {});
    // merged↔merged is false↔false (no diff), but the file contradicts the
    // UI-pinned true, so the override must follow the file.
    expect(setSessionWorkflowEnabledProvider.mock.calls.at(-1)?.[0]?.()).toBe(
      false,
    );

    mockConnectionState.resolve();
    await agentPromise;
  });

  it('does not re-pin or clear live sessions when a reload diff fires against a stale settings view', async () => {
    // The child boots with the gate off on disk; its settings view only
    // syncs through reloadScopeFromDisk, and the UI write path never
    // triggers one — so after a UI toggle the first reload diffs the new
    // merged view against a stale clone.
    let viewEnabled = false;
    const settings = {
      get merged() {
        return { experimental: { sessionWorkflow: viewEnabled } };
      },
      reloadScopeFromDisk: vi.fn(() => {
        viewEnabled = true; // the UI write persisted true behind the child's back
      }),
      getSystemHooks: vi.fn().mockReturnValue(undefined),
      getUserHooks: vi.fn().mockReturnValue({}),
      getProjectHooks: vi.fn().mockReturnValue({}),
    } as unknown as LoadedSettings;

    let installedProvider: (() => boolean) | undefined;
    const setSessionWorkflowEnabledProvider = vi.fn(
      (provider?: () => boolean) => {
        installedProvider = provider;
      },
    );
    const isSessionWorkflowEnabled = vi.fn(
      () => installedProvider?.() ?? viewEnabled,
    );
    const cfg = makeConfig({
      getSessionId: vi.fn().mockReturnValue('s-workflow-stale-reload'),
      setSessionWorkflowEnabledProvider,
      isSessionWorkflowEnabled,
    });
    const clearActiveTodoPlanRevision = vi.fn();

    vi.mocked(loadSettings).mockReturnValue(settings);
    vi.mocked(loadCliConfig).mockResolvedValue(cfg as unknown as Config);
    vi.mocked(Session).mockImplementation(
      () =>
        ({
          getDefaultReasoningConfig: vi.fn(),
          getId: vi.fn().mockReturnValue('s-workflow-stale-reload'),
          getConfig: vi.fn().mockReturnValue(cfg),
          isIdle: vi.fn().mockReturnValue(true),
          clearActiveTodoPlanRevision,
          clearTodoStopGuardTrust: vi.fn(),
          sendAvailableCommandsUpdate: vi.fn().mockResolvedValue(undefined),
          installMods: vi.fn(),
          startCronScheduler: vi.fn(),
          dispose: vi.fn(),
          takeQueuedPeerDeliveries: () => [],
        }) as unknown as InstanceType<typeof Session>,
    );
    vi.mocked(buildAvailableCommandsSnapshot).mockResolvedValue({
      availableCommands: [],
      availableSkills: [],
    });

    const agentPromise = runAcpAgent(
      makeConfig() as unknown as Config,
      settings,
      mockArgv,
    );
    await vi.waitFor(() => expect(capturedAgentFactory).toBeDefined());
    const agent = capturedAgentFactory!({
      get closed() {
        return mockConnectionState.promise;
      },
    });

    await agent.newSession({ cwd: '/reload', mcpServers: [] });

    // UI toggle ON: the serve route persists the write and pushes the
    // effective value; the child pins the override while its own settings
    // view still reads false.
    await agent.extMethod(SERVE_CONTROL_EXT_METHODS.workspaceSessionWorkflow, {
      enabled: true,
    });
    expect(setSessionWorkflowEnabledProvider).toHaveBeenCalledTimes(1);
    expect(clearActiveTodoPlanRevision).toHaveBeenCalledTimes(1);

    // The session approves a workflow plan (revision bound, execution under
    // way). Any later POST /workspace/reload diffs oldMerged cloned from the
    // stale view (false) against the reloaded disk state (true), so the
    // re-derivation condition fires — but every session's provider already
    // returns the pushed true, so neither a re-pin nor a revision clear may
    // happen.
    await agent.extMethod(SERVE_CONTROL_EXT_METHODS.workspaceReload, {});
    expect(setSessionWorkflowEnabledProvider).toHaveBeenCalledTimes(1);
    expect(clearActiveTodoPlanRevision).toHaveBeenCalledTimes(1);

    // A genuine disk flip away from the pinned value must still reach the
    // live session.
    settings.reloadScopeFromDisk = vi.fn(() => {
      viewEnabled = false;
      return true;
    });
    await agent.extMethod(SERVE_CONTROL_EXT_METHODS.workspaceReload, {});
    expect(setSessionWorkflowEnabledProvider).toHaveBeenCalledTimes(2);
    expect(installedProvider?.()).toBe(false);
    expect(clearActiveTodoPlanRevision).toHaveBeenCalledTimes(2);

    mockConnectionState.resolve();
    await agentPromise;
  });

  it('still applies a Session Workflow gate flip after the daemon settings cache was swapped', async () => {
    // `this.settings` is a replaceable "latest loaded" cache: handlers such
    // as qwen/settings/getCore swap it for a fresh loadSettings instance.
    // If the disk flips and THEN such a swap happens, the reload diff
    // compares two fresh views of the same disk state (no diff) while the
    // live session still holds its own stale LoadedSettings — the
    // re-derivation must not depend on the diff.
    const mergedSettings: Record<string, unknown> = {
      experimental: { sessionWorkflow: false },
    };
    const settings = {
      get merged() {
        return mergedSettings;
      },
      reloadScopeFromDisk: vi.fn(),
      getSystemHooks: vi.fn().mockReturnValue(undefined),
      getUserHooks: vi.fn().mockReturnValue({}),
      getProjectHooks: vi.fn().mockReturnValue({}),
    } as unknown as LoadedSettings;

    let installedProvider: (() => boolean) | undefined;
    const setSessionWorkflowEnabledProvider = vi.fn(
      (provider?: () => boolean) => {
        installedProvider = provider;
      },
    );
    const isSessionWorkflowEnabled = vi.fn(
      // The session captured gate-off at construction; its own settings
      // instance is never reloaded by the daemon's workspaceReload.
      () => installedProvider?.() ?? false,
    );
    const cfg = makeConfig({
      getSessionId: vi.fn().mockReturnValue('s-workflow-swapped-settings'),
      setSessionWorkflowEnabledProvider,
      isSessionWorkflowEnabled,
    });
    const clearActiveTodoPlanRevision = vi.fn();

    vi.mocked(loadSettings).mockReturnValue(settings);
    vi.mocked(loadCliConfig).mockResolvedValue(cfg as unknown as Config);
    vi.mocked(Session).mockImplementation(
      () =>
        ({
          getDefaultReasoningConfig: vi.fn(),
          getId: vi.fn().mockReturnValue('s-workflow-swapped-settings'),
          getConfig: vi.fn().mockReturnValue(cfg),
          isIdle: vi.fn().mockReturnValue(true),
          clearActiveTodoPlanRevision,
          clearTodoStopGuardTrust: vi.fn(),
          sendAvailableCommandsUpdate: vi.fn().mockResolvedValue(undefined),
          installMods: vi.fn(),
          startCronScheduler: vi.fn(),
          dispose: vi.fn(),
          takeQueuedPeerDeliveries: () => [],
        }) as unknown as InstanceType<typeof Session>,
    );
    vi.mocked(buildAvailableCommandsSnapshot).mockResolvedValue({
      availableCommands: [],
      availableSkills: [],
    });

    const agentPromise = runAcpAgent(
      makeConfig() as unknown as Config,
      settings,
      mockArgv,
    );
    await vi.waitFor(() => expect(capturedAgentFactory).toBeDefined());
    const agent = capturedAgentFactory!({
      get closed() {
        return mockConnectionState.promise;
      },
    });

    await agent.newSession({ cwd: '/reload', mcpServers: [] });

    // The disk flips to gate-on, and a handler then swaps the daemon's
    // settings cache for a fresh load that already carries the new state.
    const freshSettings = {
      merged: { experimental: { sessionWorkflow: true } },
      user: { settings: {}, path: '/home/u/.10router/settings.json' },
      workspace: { settings: {}, path: '/reload/.10router/settings.json' },
      isTrusted: true,
      reloadScopeFromDisk: vi.fn(),
      getSystemHooks: vi.fn().mockReturnValue(undefined),
      getUserHooks: vi.fn().mockReturnValue({}),
      getProjectHooks: vi.fn().mockReturnValue({}),
    } as unknown as LoadedSettings;
    vi.mocked(loadSettings).mockReturnValue(freshSettings);
    await agent.extMethod('qwen/settings/getCore', {});

    // oldMerged (cloned from the fresh cache) and newMerged both read true,
    // so a diff-based re-derivation would skip the live session entirely.
    await agent.extMethod(SERVE_CONTROL_EXT_METHODS.workspaceReload, {});

    expect(installedProvider?.()).toBe(true);
    expect(clearActiveTodoPlanRevision).toHaveBeenCalledTimes(1);

    mockConnectionState.resolve();
    await agentPromise;
  });

  it('still applies an approval-mode flip after the daemon settings cache was swapped', async () => {
    // `this.settings` is a replaceable "latest loaded" cache: handlers such
    // as qwen/settings/getCore swap it for a fresh loadSettings instance.
    // If the disk flips and THEN such a swap happens, the reload diff
    // compares two fresh views of the same disk state (no diff) while the
    // live session still runs the old mode — the approval-mode application
    // must not depend on the diff.
    const mergedSettings: Record<string, unknown> = {
      tools: { approvalMode: 'default' },
    };
    const settings = {
      get merged() {
        return mergedSettings;
      },
      reloadScopeFromDisk: vi.fn(),
      getSystemHooks: vi.fn().mockReturnValue(undefined),
      getUserHooks: vi.fn().mockReturnValue({}),
      getProjectHooks: vi.fn().mockReturnValue({}),
    } as unknown as LoadedSettings;

    let approvalMode = 'default';
    const setApprovalMode = vi.fn((mode: string) => {
      approvalMode = mode;
    });
    const cfg = makeConfig({
      getSessionId: vi.fn().mockReturnValue('s-approval-swapped-settings'),
      getApprovalMode: vi.fn(() => approvalMode),
      setApprovalMode,
      setDisabledTools: vi.fn(),
      // The reload re-derivation applies the Session Workflow gate to live
      // sessions unconditionally; report the (unchanged) effective gate so
      // the per-session no-op check skips this session and the clear counts
      // below stay attributable to the approval-mode application.
      isSessionWorkflowEnabled: vi.fn().mockReturnValue(false),
    });
    const clearActiveTodoPlanRevision = vi.fn();
    const clearTodoStopGuardTrust = vi.fn();

    vi.mocked(loadSettings).mockReturnValue(settings);
    vi.mocked(loadCliConfig).mockResolvedValue(cfg as unknown as Config);
    vi.mocked(Session).mockImplementation(
      () =>
        ({
          getDefaultReasoningConfig: vi.fn(),
          getId: vi.fn().mockReturnValue('s-approval-swapped-settings'),
          getConfig: vi.fn().mockReturnValue(cfg),
          isIdle: vi.fn().mockReturnValue(true),
          clearActiveTodoPlanRevision,
          clearTodoStopGuardTrust,
          sendAvailableCommandsUpdate: vi.fn().mockResolvedValue(undefined),
          installMods: vi.fn(),
          startCronScheduler: vi.fn(),
          dispose: vi.fn(),
          takeQueuedPeerDeliveries: () => [],
        }) as unknown as InstanceType<typeof Session>,
    );
    vi.mocked(buildAvailableCommandsSnapshot).mockResolvedValue({
      availableCommands: [],
      availableSkills: [],
    });

    const agentPromise = runAcpAgent(
      makeConfig() as unknown as Config,
      settings,
      mockArgv,
    );
    await vi.waitFor(() => expect(capturedAgentFactory).toBeDefined());
    const agent = capturedAgentFactory!({
      get closed() {
        return mockConnectionState.promise;
      },
    });

    await agent.newSession({ cwd: '/reload', mcpServers: [] });

    // The disk flips to plan, and a handler then swaps the daemon's
    // settings cache for a fresh load that already carries the new state.
    const freshSettings = {
      merged: { tools: { approvalMode: 'plan' } },
      user: { settings: {}, path: '/home/u/.10router/settings.json' },
      workspace: { settings: {}, path: '/reload/.10router/settings.json' },
      isTrusted: true,
      reloadScopeFromDisk: vi.fn(),
      getSystemHooks: vi.fn().mockReturnValue(undefined),
      getUserHooks: vi.fn().mockReturnValue({}),
      getProjectHooks: vi.fn().mockReturnValue({}),
    } as unknown as LoadedSettings;
    vi.mocked(loadSettings).mockReturnValue(freshSettings);
    await agent.extMethod('qwen/settings/getCore', {});

    const approvalModes = APPROVAL_MODES as unknown as string[];
    const originalApprovalModes = [...approvalModes];
    approvalModes.splice(0, approvalModes.length, 'default', 'plan');
    try {
      // oldMerged (cloned from the fresh cache) and newMerged both read
      // plan, so a diff-based application would skip the live session
      // entirely.
      await agent.extMethod(SERVE_CONTROL_EXT_METHODS.workspaceReload, {});

      expect(setApprovalMode).toHaveBeenCalledWith('plan');
      expect(approvalMode).toBe('plan');
      expect(clearActiveTodoPlanRevision).toHaveBeenCalledTimes(1);
      expect(clearTodoStopGuardTrust).toHaveBeenCalledTimes(1);

      // A follow-up no-edit reload must stay a per-session no-op.
      setApprovalMode.mockClear();
      clearActiveTodoPlanRevision.mockClear();
      clearTodoStopGuardTrust.mockClear();
      await agent.extMethod(SERVE_CONTROL_EXT_METHODS.workspaceReload, {});
      expect(setApprovalMode).not.toHaveBeenCalled();
      expect(clearActiveTodoPlanRevision).not.toHaveBeenCalled();
      expect(clearTodoStopGuardTrust).not.toHaveBeenCalled();
    } finally {
      approvalModes.splice(0, approvalModes.length, ...originalApprovalModes);
    }

    mockConnectionState.resolve();
    await agentPromise;
  });

  it('keeps runtime-only approval-mode transitions across unchanged-file reloads', async () => {
    // The file pins plan; the session legitimately exits plan through an
    // approved exit_plan_mode, which switches the live mode at runtime
    // without changing workspace settings. A reload
    // whose file value is unchanged must not re-apply the disk value: that
    // would flip the executing session back into PLAN between turns and
    // destroy its approved revision + stop-guard trust.
    let mergedSettings: Record<string, unknown> = {
      tools: { approvalMode: 'plan' },
    };
    const settings = {
      get merged() {
        return mergedSettings;
      },
      reloadScopeFromDisk: vi.fn(),
      getSystemHooks: vi.fn().mockReturnValue(undefined),
      getUserHooks: vi.fn().mockReturnValue({}),
      getProjectHooks: vi.fn().mockReturnValue({}),
    } as unknown as LoadedSettings;

    let approvalMode = 'plan';
    const setApprovalMode = vi.fn((mode: string) => {
      approvalMode = mode;
    });
    const cfg = makeConfig({
      getSessionId: vi.fn().mockReturnValue('s-runtime-mode'),
      getApprovalMode: vi.fn(() => approvalMode),
      setApprovalMode,
      setDisabledTools: vi.fn(),
      isSessionWorkflowEnabled: vi.fn().mockReturnValue(false),
    });
    const clearActiveTodoPlanRevision = vi.fn();
    const clearTodoStopGuardTrust = vi.fn();

    vi.mocked(loadSettings).mockReturnValue(settings);
    vi.mocked(loadCliConfig).mockResolvedValue(cfg as unknown as Config);
    vi.mocked(Session).mockImplementation(
      () =>
        ({
          getDefaultReasoningConfig: vi.fn(),
          getId: vi.fn().mockReturnValue('s-runtime-mode'),
          getConfig: vi.fn().mockReturnValue(cfg),
          isIdle: vi.fn().mockReturnValue(true),
          clearActiveTodoPlanRevision,
          clearTodoStopGuardTrust,
          sendAvailableCommandsUpdate: vi.fn().mockResolvedValue(undefined),
          installMods: vi.fn(),
          startCronScheduler: vi.fn(),
          dispose: vi.fn(),
          takeQueuedPeerDeliveries: () => [],
        }) as unknown as InstanceType<typeof Session>,
    );
    vi.mocked(buildAvailableCommandsSnapshot).mockResolvedValue({
      availableCommands: [],
      availableSkills: [],
    });

    const agentPromise = runAcpAgent(
      makeConfig() as unknown as Config,
      settings,
      mockArgv,
    );
    await vi.waitFor(() => expect(capturedAgentFactory).toBeDefined());
    const agent = capturedAgentFactory!({
      get closed() {
        return mockConnectionState.promise;
      },
    });

    await agent.newSession({ cwd: '/reload', mcpServers: [] });
    const approvalModes = APPROVAL_MODES as unknown as string[];
    const originalApprovalModes = [...approvalModes];
    approvalModes.splice(0, approvalModes.length, 'default', 'plan', 'auto');
    try {
      // Runtime-only transition (approved plan exit): the live session drops
      // to default between turns while the file still says plan. An
      // unrelated-settings reload must leave it alone.
      approvalMode = 'default';
      await agent.extMethod(SERVE_CONTROL_EXT_METHODS.workspaceReload, {});
      expect(setApprovalMode).not.toHaveBeenCalled();
      expect(clearActiveTodoPlanRevision).not.toHaveBeenCalled();
      expect(clearTodoStopGuardTrust).not.toHaveBeenCalled();
      expect(approvalMode).toBe('default');

      // The disk flips plan→default; the session already sits on default, so
      // the per-session guard no-ops, but the daemon baseline advances...
      mergedSettings = { tools: { approvalMode: 'default' } };
      await agent.extMethod(SERVE_CONTROL_EXT_METHODS.workspaceReload, {});
      expect(setApprovalMode).not.toHaveBeenCalled();

      // ...which keeps the mirror direction safe too: the file is default
      // while the user drafts in PLAN at runtime (session/set_mode never
      // persists), and a no-edit reload must not discard the draft.
      approvalMode = 'plan';
      await agent.extMethod(SERVE_CONTROL_EXT_METHODS.workspaceReload, {});
      expect(setApprovalMode).not.toHaveBeenCalled();
      expect(clearActiveTodoPlanRevision).not.toHaveBeenCalled();
      expect(approvalMode).toBe('plan');

      // A genuine disk flip must still reach the runtime-diverged session.
      mergedSettings = { tools: { approvalMode: 'auto' } };
      await agent.extMethod(SERVE_CONTROL_EXT_METHODS.workspaceReload, {});
      expect(setApprovalMode).toHaveBeenCalledWith('auto');
      expect(approvalMode).toBe('auto');
      expect(clearActiveTodoPlanRevision).toHaveBeenCalledTimes(1);
      expect(clearTodoStopGuardTrust).not.toHaveBeenCalled();
    } finally {
      approvalModes.splice(0, approvalModes.length, ...originalApprovalModes);
    }

    mockConnectionState.resolve();
    await agentPromise;
  });
});
