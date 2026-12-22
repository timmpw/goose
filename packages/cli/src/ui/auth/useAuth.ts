/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Config, ProviderSetupInputs } from '@qwen-code/qwen-code-core';
import { logAuth } from '@qwen-code/qwen-code-core/telemetry/loggers.js';
import { AuthEvent } from '@qwen-code/qwen-code-core/telemetry/types.js';
import { AuthType } from '@qwen-code/qwen-code-core/utils/auth-type.js';
import { getErrorMessage } from '@qwen-code/qwen-code-core/utils/errors.js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { LoadedSettings } from '../../config/settings.js';
import { AuthState, MessageType } from '../types.js';
import type { HistoryItemWithoutId } from '../types.js';
import { t } from '../../i18n/index.js';
import { installTenrouterProvider } from './tenrouter-auth.js';

export type AuthUiState = {
  authError: string | null;
  isAuthDialogOpen: boolean;
  isAuthDialogDismissible: boolean;
  isAuthenticating: boolean;
  pendingAuthType: AuthType | undefined;
};

export type AuthController = {
  state: AuthUiState;
  actions: {
    setAuthState: (state: AuthState) => void;
    onAuthError: (error: string | null) => void;
    /** Close the /auth dialog without changing the active provider. */
    closeAuthDialog: () => void;
    /** Persist the validated 10Router key and its model list, then switch to it. */
    handleProviderSubmit: (inputs: ProviderSetupInputs) => Promise<void>;
    openAuthDialog: () => void;
    cancelAuthentication: () => void;
  };
};

export const useAuthCommand = (
  settings: LoadedSettings,
  config: Config,
  addItem: (item: HistoryItemWithoutId, timestamp: number) => void,
  onAuthChange?: () => void,
) => {
  const unAuthenticated = config.getAuthType() === undefined;

  const [authState, setAuthState] = useState<AuthState>(
    unAuthenticated ? AuthState.Updating : AuthState.Unauthenticated,
  );
  const [authError, setAuthError] = useState<string | null>(null);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [isAuthDialogOpen, setIsAuthDialogOpen] = useState(
    process.env['QWEN_ACP_TERMINAL_AUTH'] === '1' || unAuthenticated,
  );
  const [isAuthDialogDismissible, setIsAuthDialogDismissible] = useState(false);
  const [pendingAuthType, setPendingAuthType] = useState<AuthType | undefined>(
    undefined,
  );

  // The dialog also auto-opens at startup when unauthenticated; only a
  // command-opened dialog has an /auth invocation record to pair with.
  const openedViaCommandRef = useRef(false);

  const onAuthError = useCallback((error: string | null) => {
    setAuthError(error);
    if (error) {
      setAuthState(AuthState.Updating);
      setIsAuthDialogOpen(true);
    }
  }, []);

  const completeAuthentication = useCallback(() => {
    setAuthError(null);
    setAuthState(AuthState.Authenticated);
    setPendingAuthType(undefined);
    setIsAuthDialogOpen(false);
    setIsAuthDialogDismissible(false);
    setIsAuthenticating(false);
    onAuthChange?.();
  }, [onAuthChange]);

  const handleProviderSubmit = useCallback(
    async (inputs: ProviderSetupInputs) => {
      const protocol = AuthType.USE_ANTHROPIC;
      try {
        setPendingAuthType(protocol);
        setIsAuthenticating(true);
        setAuthError(null);

        const plan = await installTenrouterProvider(settings, config, inputs);
        completeAuthentication();

        const feedbackItem: HistoryItemWithoutId & Record<string, unknown> = {
          type: MessageType.INFO,
          text: t(
            'Connected to 10Router ({{model}}). Use /model to switch models.',
            { model: plan.modelSelection?.modelId ?? config.getModel() },
          ),
        };
        addItem(feedbackItem, Date.now());
        if (openedViaCommandRef.current) {
          openedViaCommandRef.current = false;
          config.getChatRecordingService?.()?.recordSlashCommand({
            phase: 'result',
            rawCommand: '/auth',
            outputHistoryItems: [feedbackItem],
          });
        }

        logAuth(config, new AuthEvent(protocol, 'manual', 'success'));
      } catch (error) {
        setIsAuthenticating(false);
        const msg = t('Failed to authenticate. Message: {{message}}', {
          message: getErrorMessage(error),
        });
        onAuthError(msg);
        logAuth(config, new AuthEvent(protocol, 'manual', 'error', msg));
      }
    },
    [settings, config, completeAuthentication, addItem, onAuthError],
  );

  const openAuthDialog = useCallback(() => {
    setAuthError(null);
    if (!config.getAuthType()) {
      setAuthState(AuthState.Unauthenticated);
      setPendingAuthType(undefined);
      setIsAuthenticating(false);
      onAuthChange?.();
    }
    openedViaCommandRef.current = true;
    setIsAuthDialogDismissible(true);
    setIsAuthDialogOpen(true);
  }, [config, onAuthChange]);

  const closeAuthDialog = useCallback(() => {
    openedViaCommandRef.current = false;
    setIsAuthDialogDismissible(false);
    setIsAuthDialogOpen(false);
    setAuthError(null);
  }, []);

  const cancelAuthentication = useCallback(() => {
    if (isAuthenticating && pendingAuthType) {
      logAuth(config, new AuthEvent(pendingAuthType, 'manual', 'cancelled'));
    }
    setIsAuthenticating(false);
    setIsAuthDialogOpen(true);
    setAuthError(null);
  }, [isAuthenticating, pendingAuthType, config]);

  useEffect(() => {
    const val = process.env['QWEN_DEFAULT_AUTH_TYPE'];
    if (val && val !== AuthType.USE_ANTHROPIC) {
      onAuthError(
        t(
          'Invalid QWEN_DEFAULT_AUTH_TYPE value: "{{value}}". 10Router only supports "{{supported}}".',
          { value: val, supported: AuthType.USE_ANTHROPIC },
        ),
      );
    }
  }, [onAuthError]);

  const state = useMemo<AuthUiState>(
    () => ({
      authError,
      isAuthDialogOpen,
      isAuthDialogDismissible,
      isAuthenticating,
      pendingAuthType,
    }),
    [
      authError,
      isAuthDialogOpen,
      isAuthDialogDismissible,
      isAuthenticating,
      pendingAuthType,
    ],
  );

  const actions = useMemo<AuthController['actions']>(
    () => ({
      setAuthState,
      onAuthError,
      closeAuthDialog,
      handleProviderSubmit,
      openAuthDialog,
      cancelAuthentication,
    }),
    [
      onAuthError,
      closeAuthDialog,
      handleProviderSubmit,
      openAuthDialog,
      cancelAuthentication,
    ],
  );

  return {
    authState,
    setAuthState,
    authError,
    onAuthError,
    isAuthDialogOpen,
    isAuthenticating,
    pendingAuthType,
    closeAuthDialog,
    handleProviderSubmit,
    openAuthDialog,
    cancelAuthentication,
    state,
    actions,
  };
};
