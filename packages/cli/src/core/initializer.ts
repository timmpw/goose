/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Config } from '@qwen-code/qwen-code-core';
import { IdeClient } from '@qwen-code/qwen-code-core/ide/ide-client.js';
import { logIdeConnection } from '@qwen-code/qwen-code-core/telemetry/loggers.js';
import {
  IdeConnectionEvent,
  IdeConnectionType,
} from '@qwen-code/qwen-code-core/telemetry/types.js';
import { type LoadedSettings } from '../config/settings.js';
import { hasTenrouterApiKey } from '../config/auth.js';
import { performInitialAuth } from './auth.js';
import { validateTheme } from './theme.js';
import { initializeI18n, resolveLanguageSetting } from '../i18n/index.js';

export interface InitializationResult {
  authError: string | null;
  themeError: string | null;
  shouldOpenAuthDialog: boolean;
  memoryFileCount: number;
}

export interface InitializeAppOptions {
  /**
   * When true, skip the awaited IDE connection inside initializeApp().
   * Ordinary interactive TUI startup uses this so IDE IPC can run after first
   * paint; non-TUI paths leave it false so the first request keeps IDE context.
   */
  deferIdeConnection?: boolean;
}

/**
 * Establishes the startup IDE connection and records the connection telemetry.
 *
 * Callers choose whether to await this on the startup critical path. Headless,
 * stream-json, and ACP/Zed await it before their first request; ordinary TUI
 * startup schedules it post-render through startup prefetch.
 */
export async function connectIdeForStartup(config: Config): Promise<void> {
  if (!config.getIdeMode()) return;

  const ideClient = await IdeClient.getInstance({
    sandboxed: Boolean(config.getShellExecutionSandbox?.()),
  });
  await ideClient.connect();
  logIdeConnection(config, new IdeConnectionEvent(IdeConnectionType.START));
}

/**
 * Orchestrates the application's startup initialization.
 * This runs BEFORE the React UI is rendered.
 * @param config The application config.
 * @param settings The loaded application settings.
 * @returns The results of the initialization.
 */
export async function initializeApp(
  config: Config,
  settings: LoadedSettings,
  options: InitializeAppOptions = {},
): Promise<InitializationResult> {
  // Initialize i18n system
  await initializeI18n(
    resolveLanguageSetting(settings.merged.general?.language as string),
  );

  const authType = config.getModelsConfig().getCurrentAuthType();
  const authError = await performInitialAuth(config, authType);

  const themeError = validateTheme(settings);

  const shouldOpenAuthDialog =
    !hasTenrouterApiKey(settings.merged, config) || !!authError;

  if (!options.deferIdeConnection) {
    await connectIdeForStartup(config);
  }

  return {
    authError,
    themeError,
    shouldOpenAuthDialog,
    memoryFileCount: config.getMemoryFileCount(),
  };
}
