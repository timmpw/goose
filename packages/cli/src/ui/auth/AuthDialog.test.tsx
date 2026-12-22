/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { setTimeout as settle } from 'node:timers/promises';
import { AuthDialog } from './AuthDialog.js';
import { LoadedSettings } from '../../config/settings.js';
import type { Config } from '@qwen-code/qwen-code-core';
import { AuthType } from '@qwen-code/qwen-code-core/utils/auth-type.js';
import { renderWithProviders } from '../../test-utils/render.js';
import { UIStateContext } from '../contexts/UIStateContext.js';
import { UIActionsContext } from '../contexts/UIActionsContext.js';
import type { UIState } from '../contexts/UIStateContext.js';
import type { UIActions } from '../contexts/UIActionsContext.js';

const validateTenrouterKeyMock = vi.hoisted(() => vi.fn());

vi.mock('@qwen-code/qwen-code-core/providers/tenrouter.js', async (orig) => ({
  ...(await orig<object>()),
  validateTenrouterKey: validateTenrouterKeyMock,
}));

const KEY = '10r_abcdefghijklmnop1234';

function createSettings(): LoadedSettings {
  const empty = () => ({ settings: {}, originalSettings: {}, path: '' });
  return new LoadedSettings(
    empty(),
    empty(),
    empty(),
    empty(),
    true,
    new Set(),
  );
}

function renderDialog(
  options: {
    authError?: string | null;
    dismissible?: boolean;
    authType?: AuthType;
  } = {},
) {
  const handleProviderSubmit = vi.fn().mockResolvedValue(undefined);
  const closeAuthDialog = vi.fn();
  const uiState = {
    auth: {
      authError: options.authError ?? null,
      isAuthDialogOpen: true,
      isAuthDialogDismissible: options.dismissible ?? false,
      isAuthenticating: false,
      pendingAuthType: undefined,
    },
  } as unknown as UIState;
  const uiActions = {
    auth: {
      closeAuthDialog,
      handleProviderSubmit,
      setAuthState: vi.fn(),
      onAuthError: vi.fn(),
      openAuthDialog: vi.fn(),
      cancelAuthentication: vi.fn(),
    },
  } as unknown as UIActions;
  const config = {
    getAuthType: vi.fn(() => options.authType),
  } as unknown as Config;
  const result = renderWithProviders(
    <UIStateContext.Provider value={uiState}>
      <UIActionsContext.Provider value={uiActions}>
        <AuthDialog />
      </UIActionsContext.Provider>
    </UIStateContext.Provider>,
    { settings: createSettings(), config },
  );
  return { ...result, handleProviderSubmit, closeAuthDialog };
}

async function typeText(stdin: { write: (s: string) => void }, text: string) {
  await settle(100);
  for (const char of text) {
    stdin.write(char);
    await settle(2);
  }
  await settle(30);
}

describe('AuthDialog (10Router)', () => {
  beforeEach(() => {
    validateTenrouterKeyMock.mockReset();
  });

  it('renders a single masked 10Router API key input', async () => {
    const { lastFrame, stdin } = renderDialog();
    expect(lastFrame()).toContain('10Router API key');
    await typeText(stdin, KEY.slice(0, 8));
    await vi.waitFor(() => expect(lastFrame()).toContain('********'));
    expect(lastFrame()).not.toContain('10r_abcd');
  });

  it('installs the provider with the default model first on success', async () => {
    validateTenrouterKeyMock.mockResolvedValue({
      ok: true,
      models: ['glm-4.6', 'claude-sonnet-4-5'],
      defaultModel: 'claude-sonnet-4-5',
    });
    const { stdin, handleProviderSubmit } = renderDialog();
    await typeText(stdin, KEY);
    stdin.write('\r');
    await vi.waitFor(() => expect(handleProviderSubmit).toHaveBeenCalled());
    expect(validateTenrouterKeyMock).toHaveBeenCalledWith(
      KEY,
      expect.anything(),
    );
    expect(handleProviderSubmit).toHaveBeenCalledWith({
      baseUrl: 'https://10r.sokolov.io',
      apiKey: KEY,
      modelIds: ['claude-sonnet-4-5', 'glm-4.6'],
    });
  });

  it.each([
    [
      { ok: false, kind: 'invalid', status: 401, message: 'rejected' },
      'Invalid 10Router API key',
    ],
    [
      { ok: false, kind: 'network', message: 'ENOTFOUND' },
      "Can't reach 10r.sokolov.io",
    ],
    [
      { ok: false, kind: 'server', status: 502, message: 'bad' },
      '10Router server error (HTTP 502)',
    ],
  ])('shows a distinct message for %o', async (result, expected) => {
    validateTenrouterKeyMock.mockResolvedValue(result);
    const { stdin, lastFrame, handleProviderSubmit } = renderDialog();
    await typeText(stdin, KEY);
    stdin.write('\r');
    await vi.waitFor(() => expect(lastFrame()).toContain(expected));
    expect(handleProviderSubmit).not.toHaveBeenCalled();
  });

  it('closes on Escape when dismissible', async () => {
    const { stdin, closeAuthDialog } = renderDialog({ dismissible: true });
    await settle(100);
    stdin.write('\u001b');
    await vi.waitFor(() => expect(closeAuthDialog).toHaveBeenCalled());
  });

  it('refuses to close on Escape when no provider is configured', async () => {
    const { stdin, lastFrame, closeAuthDialog } = renderDialog();
    await settle(100);
    stdin.write('\u001b');
    await vi.waitFor(() =>
      expect(lastFrame()).toContain('You must enter a 10Router API key'),
    );
    expect(closeAuthDialog).not.toHaveBeenCalled();
  });

  it('shows the auth error passed from the controller', () => {
    const { lastFrame } = renderDialog({
      authError: 'Failed to authenticate. Message: boom',
      authType: AuthType.USE_ANTHROPIC,
    });
    expect(lastFrame()).toContain('Failed to authenticate. Message: boom');
  });
});
