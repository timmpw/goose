import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import {
  useActions,
  useWorkspace,
  useWorkspaceActions,
} from '@qwen-code/web-shell/daemon-react-sdk';
import { createDaemonRestRequest } from '../../daemon/rest-request.js';
import { useI18n } from '../../i18n';
import { DialogShell } from '../dialogs/DialogShell';
import { Button } from '../ui/button';
import { Field, FieldDescription, FieldLabel } from '../ui/field';
import { Input } from '../ui/input';
import styles from './AuthMessage.module.css';

// Mirrors TENROUTER_API_KEY_PATTERN in packages/core/src/providers/tenrouter.ts.
const TENROUTER_API_KEY_PATTERN = /^10r_[A-Za-z0-9_-]{16,}$/;
const TENROUTER_PROVIDER_ID = 'tenrouter';
const TENROUTER_GPT_PROVIDER_ID = 'tenrouter-gpt';

type AuthErrorKind = 'format' | 'invalid' | 'network' | 'server';

type ValidationResult =
  | {
      ok: true;
      models: string[];
      openaiModels?: string[];
      defaultModel?: string;
    }
  | { ok: false; kind: 'invalid' | 'network' | 'server' };

interface AuthMessageProps {
  dialog?: boolean;
  onMessage: (text: string, type?: 'status' | 'error') => void;
  onChatProviderConfigured?: () => void;
  onClose: () => void;
}

class AuthError extends Error {
  constructor(readonly kind: Exclude<AuthErrorKind, 'format'>) {
    super(kind);
  }
}

function orderedModelIds({
  models,
  defaultModel,
}: {
  models: string[];
  defaultModel?: string;
}): string[] {
  return defaultModel
    ? [defaultModel, ...models.filter((id) => id !== defaultModel)]
    : models;
}

export function AuthMessage({
  dialog = false,
  onMessage,
  onChatProviderConfigured,
  onClose,
}: AuthMessageProps) {
  const { t } = useI18n();
  const { baseUrl, token, client } = useWorkspace();
  const workspaceActions = useWorkspaceActions();
  const sessionActions = useActions();
  const inputId = useId();
  const [apiKey, setApiKey] = useState('');
  const [errorKind, setErrorKind] = useState<AuthErrorKind | null>(null);
  const [busy, setBusy] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const validate = async (key: string): Promise<ValidationResult> => {
    let response: Response;
    try {
      response = await createDaemonRestRequest(
        baseUrl,
        token,
        client,
      )('/workspace/auth/tenrouter/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: key }),
      });
    } catch {
      throw new AuthError('network');
    }
    if (response.status === 400) throw new AuthError('invalid');
    if (!response.ok) throw new AuthError('server');
    try {
      return (await response.json()) as ValidationResult;
    } catch {
      throw new AuthError('server');
    }
  };

  // The validate route only checks the key; persisting goes through the
  // regular provider install so the daemon writes settings and syncs runtime.
  const connect = async (key: string): Promise<boolean> => {
    const result = await validate(key);
    if (!result.ok) throw new AuthError(result.kind);
    // GPT first: the last install picks the selected model, which should be
    // the Claude/GLM default.
    if (result.openaiModels?.length) {
      await workspaceActions
        .installAuthProvider({
          providerId: TENROUTER_GPT_PROVIDER_ID,
          apiKey: key,
          modelIds: result.openaiModels,
        })
        .catch(() => undefined);
    }
    let install;
    try {
      install = await workspaceActions.installAuthProvider({
        providerId: TENROUTER_PROVIDER_ID,
        apiKey: key,
        modelIds: orderedModelIds(result),
      });
    } catch {
      throw new AuthError('server');
    }
    if (install.runtimeSync?.status === 'failed') return false;
    try {
      await sessionActions.refreshModels(undefined, {
        reloadProviders: false,
      });
      return true;
    } catch {
      return false;
    }
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const key = apiKey.trim();
    if (!TENROUTER_API_KEY_PATTERN.test(key)) {
      setErrorKind('format');
      return;
    }
    setErrorKind(null);
    setBusy(true);
    connect(key)
      .then((synced) => {
        if (!mountedRef.current) return;
        if (synced) onChatProviderConfigured?.();
        const saved = t('auth.tenrouter.saved');
        onMessage(
          synced
            ? saved
            : `${saved}\n\n${t('settings.models.runtimeSyncFailed')}`,
        );
        onClose();
      })
      .catch((error: unknown) => {
        if (!mountedRef.current) return;
        setErrorKind(error instanceof AuthError ? error.kind : 'server');
      })
      .finally(() => {
        if (mountedRef.current) setBusy(false);
      });
  };

  const content = (
    <form className={styles.panel} onSubmit={submit} noValidate>
      <Field>
        <FieldLabel htmlFor={inputId}>{t('auth.tenrouter.apiKey')}</FieldLabel>
        <Input
          id={inputId}
          type="password"
          autoComplete="off"
          spellCheck={false}
          autoFocus
          placeholder="10r_…"
          value={apiKey}
          disabled={busy}
          aria-invalid={errorKind !== null}
          onChange={(event) => {
            setApiKey(event.target.value);
            if (errorKind) setErrorKind(null);
          }}
        />
        <FieldDescription>{t('auth.tenrouter.description')}</FieldDescription>
      </Field>
      {errorKind && (
        <div className={styles.error} role="alert">
          {t(`auth.tenrouter.error.${errorKind}`)}
        </div>
      )}
      <div className={styles.actions}>
        <Button type="submit" disabled={busy || apiKey.trim() === ''}>
          {busy ? t('auth.tenrouter.checking') : t('auth.tenrouter.submit')}
        </Button>
      </div>
    </form>
  );

  return dialog ? (
    <DialogShell title={t('auth.title')} size="sm" onClose={onClose}>
      {content}
    </DialogShell>
  ) : (
    content
  );
}
