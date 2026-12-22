/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { Box, Text } from 'ink';
import { validateTenrouterKey } from '@qwen-code/qwen-code-core/providers/tenrouter.js';
import { theme } from '../semantic-colors.js';
import { useKeypress } from '../hooks/useKeypress.js';
import { TextInput } from '../components/shared/TextInput.js';
import { useUIState } from '../contexts/UIStateContext.js';
import { useUIActions } from '../contexts/UIActionsContext.js';
import { useConfig } from '../contexts/ConfigContext.js';
import { t } from '../../i18n/index.js';
import {
  buildTenrouterSetupInputs,
  tenrouterValidationErrorMessage,
} from './tenrouter-auth.js';

export function AuthDialog(): React.JSX.Element {
  const {
    auth: { authError, isAuthDialogDismissible },
  } = useUIState();
  const {
    auth: { closeAuthDialog, handleProviderSubmit, onAuthError },
  } = useUIActions();
  const config = useConfig();

  const [apiKey, setApiKey] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [validating, setValidating] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const submit = async (value: string) => {
    const key = value.trim();
    if (!key || validating) return;
    setErrorMessage(null);
    onAuthError(null);
    setValidating(true);
    const controller = new AbortController();
    abortRef.current = controller;
    const result = await validateTenrouterKey(key, {
      signal: controller.signal,
    });
    if (controller.signal.aborted) return;
    setValidating(false);
    if (!result.ok) {
      setErrorMessage(tenrouterValidationErrorMessage(result));
      return;
    }
    if (result.models.length === 0) {
      setErrorMessage(t('10Router returned no models for this API key.'));
      return;
    }
    await handleProviderSubmit(
      buildTenrouterSetupInputs(key, result.models, result.defaultModel),
    );
  };

  useKeypress(
    (key) => {
      if (key.name !== 'escape') return;
      if (validating) {
        abortRef.current?.abort();
        setValidating(false);
        return;
      }
      if (isAuthDialogDismissible) {
        closeAuthDialog();
        return;
      }
      if (config.getAuthType() === undefined) {
        setErrorMessage(
          t(
            'You must enter a 10Router API key to proceed. Press Ctrl+C again to exit.',
          ),
        );
        return;
      }
      closeAuthDialog();
    },
    { isActive: true },
  );

  const error = errorMessage || authError;

  return (
    <Box
      borderStyle="single"
      borderColor={theme.border.default}
      flexDirection="column"
      padding={1}
      width="100%"
    >
      <Text bold>{t('10Router API key')}</Text>
      <Box marginTop={1}>
        <Text color={theme.text.secondary}>
          {t('Paste your 10Router API key (starts with 10r_).')}
        </Text>
      </Box>
      <Box marginTop={1}>
        <TextInput
          value={apiKey}
          onChange={setApiKey}
          onSubmit={(value) => void submit(value)}
          placeholder="10r_..."
          isActive={!validating}
          mask
        />
      </Box>
      {validating && (
        <Box marginTop={1}>
          <Text color={theme.text.secondary}>{t('Checking key...')}</Text>
        </Box>
      )}
      {error && (
        <Box marginTop={1}>
          <Text color={theme.status.error}>{error}</Text>
        </Box>
      )}
      <Box marginTop={1}>
        <Text color={theme.text.secondary}>
          {t('Enter to connect, Esc to cancel')}
        </Text>
      </Box>
    </Box>
  );
}
