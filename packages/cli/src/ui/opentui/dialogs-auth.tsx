/* eslint-disable react/no-unknown-property */
/** @jsxImportSource @opentui/react */
/**
 * @license
 * Copyright 2026 Qwen
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * /auth for the OpenTUI renderer: a native port of ink's AuthDialog — a
 * single masked 10Router API key field that validates the key against the hub
 * and installs the provider through the shared install-plan path.
 */

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { Command, keyMatchers } from '../keyMatchers.js';
import { useKeyboard, usePaste, useRenderer } from '@opentui/react';
import type { PasteEvent } from '@opentui/core';
import { decodePasteBytes } from '@opentui/core';
import type { Config } from '@qwen-code/qwen-code-core';
import { validateTenrouterKey } from '@qwen-code/qwen-code-core/providers/tenrouter.js';
import { logAuth } from '@qwen-code/qwen-code-core/telemetry/loggers.js';
import { AuthEvent } from '@qwen-code/qwen-code-core/telemetry/types.js';
import { AuthType } from '@qwen-code/qwen-code-core/utils/auth-type.js';
import { getErrorMessage } from '@qwen-code/qwen-code-core/utils/errors.js';
import type { LoadedSettings } from '../../config/settings.js';
import { t } from '../../i18n/index.js';
import { toOriginalKey } from './key-map.js';
import { isPrintableKeyInput } from './input-prompt-key.js';
import { normalizePastedText } from './input-prompt-model.js';
import { sanitizeTerminalText } from '../utils/textUtils.js';
import { caretSpans, useLineEdit } from './line-edit.js';
import { Shell } from './dialogs-misc.js';
import { C } from './theme.js';
import {
  buildTenrouterSetupInputs,
  installTenrouterProvider,
  tenrouterValidationErrorMessage,
} from '../auth/tenrouter-auth.js';

const NAV_HINT_INPUT = t('Enter to connect, Esc to cancel');

/**
 * A dialog field's text with ink's software cursor: the cell under the caret
 * drawn on a background, and an empty field putting that cell on its
 * placeholder's first character so it still shows where text will start.
 */
function FieldText({
  value,
  caret,
  placeholder,
  active,
}: {
  value: string;
  caret: number;
  placeholder?: string;
  active?: boolean;
}) {
  if (value.length === 0 && placeholder) {
    if (!active)
      return (
        <text id={`screen-reader-caret-inactive-${caret}`} fg={C.dim}>
          {placeholder}
        </text>
      );
    return (
      <>
        <text id={`screen-reader-caret-active-${caret}`} bg={C.accent}>
          {placeholder.slice(0, 1)}
        </text>
        <text fg={C.dim}>{placeholder.slice(1)}</text>
      </>
    );
  }
  const spans = caretSpans({ text: value, cursor: caret });
  const before = sanitizeTerminalText(spans.before);
  const after = sanitizeTerminalText(spans.after);
  return (
    <>
      {before ? <text fg={C.text}>{before}</text> : null}
      {/* The character belongs to the value whatever owns the focus; only the
          highlight says which field the caret is in. Dropping it while inactive
          would print a value one character shorter than the one held. */}
      {active ? (
        <text id={`screen-reader-caret-active-${caret}`} bg={C.accent}>
          {sanitizeTerminalText(spans.at) || ' '}
        </text>
      ) : (
        <text id={`screen-reader-caret-inactive-${caret}`} fg={C.text}>
          {sanitizeTerminalText(spans.at)}
        </text>
      )}
      {after ? <text fg={C.text}>{after}</text> : null}
    </>
  );
}

function InputLine({
  value,
  caret,
  placeholder,
  active,
  marginTop = 1,
  secret = false,
}: {
  secret?: boolean;
  value: string;
  caret: number;
  placeholder?: string;
  active?: boolean;
  marginTop?: number;
}) {
  return (
    <box
      id={
        secret
          ? 'screen-reader-protected-input'
          : value.length === 0 && placeholder
            ? 'screen-reader-input-line-placeholder'
            : 'screen-reader-input-line'
      }
      flexDirection="row"
      marginTop={marginTop}
    >
      <text id="screen-reader-input-glyph" fg={C.accent}>
        {'> '}
      </text>
      <FieldText
        value={value}
        caret={caret}
        placeholder={placeholder}
        active={active}
      />
    </box>
  );
}

/**
 * Shared single-line text-input key handling (backend ask-user parity). Returns
 * the caret offset so the row can put its cursor cell where ink's would be. The
 * submit's own verdict is what settles the field, so a step that reports nothing
 * cannot leave the latch unarmed. `retrySeq` re-arms it: on the last step a
 * `true` only means the install was fired, and when that install fails the same
 * step stays mounted for the rest of the dialog's life.
 */
function useLineInputKeys(
  value: string,
  onChange: (next: string) => void,
  onSubmit: (text: string) => boolean,
  retrySeq: number,
): number {
  const line = useLineEdit(value, onChange, retrySeq);
  useKeyboard((key) => {
    if (line.settled) return;
    const o = toOriginalKey(key);
    if (o.name === 'return' || o.name === 'enter') {
      if (onSubmit(line.text)) line.settle();
      return;
    }
    if (keyMatchers[Command.CLEAR_INPUT](o)) {
      line.clear();
      return;
    }
    if (!line.handleKey(o) && isPrintableKeyInput(key)) {
      line.insert(key.sequence);
    }
  });
  // Bracketed pastes arrive as one PasteEvent with no keypress per character
  // (ink parity: its keypress state machine broadcasts the buffered paste as a
  // single `paste` key, which TextInput's buffer inserts verbatim). The main
  // composer's editor is unfocused while a dialog owns input, so consume the
  // paste here instead of letting it drop.
  usePaste((event: PasteEvent) => {
    const text = normalizePastedText(decodePasteBytes(event.bytes));
    if (!text) return;
    event.preventDefault();
    line.insert(text);
  });
  return line.caret;
}

type AuthDialogProps = {
  config?: Config;
  settings: LoadedSettings;
  onClose: () => void;
  /** Append a command-style message to the chat history (success feedback). */
  notify?: (text: string) => void;
  /** Startup auth failure surfaced by the auto-open (U-6); null when the
   * dialog opened because no auth type is configured. */
  initialError?: string;
  openedViaCommand?: boolean;
  /** The popup region's row budget; the wizard's radio lists window from it. */
  availableTerminalHeight?: number;
};

export function OpenTuiAuthDialog(props: AuthDialogProps) {
  // Without a live config (settings-only mount) there is nothing to connect:
  // keep the pre-flow read-only summary instead of a broken wizard.
  if (!props.config) {
    return (
      <Shell title={t('Auth')} onClose={props.onClose} shrinkable>
        <box flexDirection="column" marginTop={1}>
          <text fg={C.dim}>
            {t('Credentials resolved from settings/env; use /model to switch.')}
          </text>
        </box>
      </Shell>
    );
  }
  return <AuthDialogFlow {...props} config={props.config} />;
}

function AuthDialogFlow({
  config,
  settings,
  onClose,
  notify,
  initialError,
  openedViaCommand,
}: AuthDialogProps & { config: Config }) {
  const [errorMessage, setErrorMessage] = useState<string | null>(
    initialError ?? null,
  );
  const [apiKey, setApiKey] = useState('');
  const [busy, setBusy] = useState(false);
  // The field latches shut on the Enter that submits it; bumping this hands
  // it back after a failed validation or install.
  const [retrySeq, setRetrySeq] = useState(0);
  const abortRef = useRef<AbortController | null>(null);
  useEffect(() => () => abortRef.current?.abort(), []);

  const connect = useCallback(
    async (key: string) => {
      const protocol = AuthType.USE_ANTHROPIC;
      const controller = new AbortController();
      abortRef.current = controller;
      setBusy(true);
      setErrorMessage(null);
      const fail = (msg: string) => {
        setErrorMessage(msg);
        setBusy(false);
        setRetrySeq((n) => n + 1);
      };
      const result = await validateTenrouterKey(key, {
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      if (!result.ok) {
        fail(tenrouterValidationErrorMessage(result));
        return;
      }
      if (result.models.length === 0) {
        fail(t('10Router returned no models for this API key.'));
        return;
      }
      try {
        const plan = await installTenrouterProvider(
          settings,
          config,
          buildTenrouterSetupInputs(key, result.models, result.defaultModel),
        );
        notify?.(
          t('Connected to 10Router ({{model}}). Use /model to switch models.', {
            model: plan.modelSelection?.modelId ?? config.getModel(),
          }),
        );
        logAuth(config, new AuthEvent(protocol, 'manual', 'success'));
        onClose();
      } catch (error) {
        const msg = t('Failed to authenticate. Message: {{message}}', {
          message: getErrorMessage(error),
        });
        fail(msg);
        logAuth(config, new AuthEvent(protocol, 'manual', 'error', msg));
      }
    },
    [settings, config, notify, onClose],
  );

  const caret = useLineInputKeys(
    apiKey,
    setApiKey,
    (text) => {
      const key = text.trim();
      if (!key) return false;
      void connect(key);
      return true;
    },
    retrySeq,
  );

  const renderer = useRenderer();
  useLayoutEffect(() => {
    const onRaw = (seq: string): boolean => {
      if (seq !== '\x1b') return false;
      if (busy) {
        abortRef.current?.abort();
        setBusy(false);
        setRetrySeq((n) => n + 1);
        return true;
      }
      if (openedViaCommand) {
        onClose();
        return true;
      }
      if (initialError && errorMessage === initialError) {
        onClose();
        return true;
      }
      if (config.getAuthType() === undefined) {
        setErrorMessage(
          t(
            'You must enter a 10Router API key to proceed. Press Ctrl+C again to exit.',
          ),
        );
        return true;
      }
      onClose();
      return true;
    };
    renderer.addInputHandler(onRaw);
    return () => renderer.removeInputHandler(onRaw);
  }, [
    renderer,
    busy,
    errorMessage,
    initialError,
    openedViaCommand,
    config,
    onClose,
  ]);

  return (
    <Shell title={t('10Router API key')} onClose={onClose} borderStyle="single">
      <box flexDirection="column" marginTop={1}>
        <text fg={C.dim}>
          {t('Paste your 10Router API key (starts with 10r_).')}
        </text>
        <InputLine
          secret
          value={'*'.repeat(apiKey.length)}
          caret={caret}
          placeholder="10r_..."
          active={!busy}
        />
        {busy && (
          <box marginTop={1}>
            <text fg={C.dim}>{t('Checking key...')}</text>
          </box>
        )}
        {errorMessage && (
          <box marginTop={1}>
            <text fg={C.red}>{errorMessage}</text>
          </box>
        )}
        <box marginTop={1}>
          <text fg={C.dim}>{NAV_HINT_INPUT}</text>
        </box>
      </box>
    </Shell>
  );
}
