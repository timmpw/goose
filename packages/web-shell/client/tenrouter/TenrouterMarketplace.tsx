/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

import { BlocksIcon, DownloadIcon, SendIcon } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from 'react';
import { useWorkspace } from '@qwen-code/web-shell/daemon-react-sdk';
import { DialogShell } from '../components/dialogs/DialogShell';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Field, FieldDescription, FieldLabel } from '../components/ui/field';
import { Input } from '../components/ui/input';
import { createDaemonRestRequest } from '../daemon/rest-request.js';
import { useI18n } from '../i18n';
import {
  agentMarkdown,
  buildMcpServerConfig,
  type MarketplaceAgentConfig,
  type MarketplaceEntry,
  type MarketplaceKind,
  type MarketplaceMcpConfig,
  type MarketplaceSubmission,
} from './marketplace';
import styles from './TenrouterMarketplace.module.css';

const BASE = '/workspace/tenrouter/marketplace';

type Request = ReturnType<typeof createDaemonRestRequest>;

class MarketplaceRequestError extends Error {
  constructor(
    message: string,
    readonly code?: string,
  ) {
    super(message);
  }
}

async function readJson<T>(response: Response): Promise<T> {
  const body = (await response.json().catch(() => ({}))) as T & {
    error?: string;
    code?: string;
  };
  if (!response.ok) {
    throw new MarketplaceRequestError(
      body.error || `HTTP ${response.status}`,
      body.code,
    );
  }
  return body;
}

function useDaemonRequest(): Request {
  const { baseUrl, token, client } = useWorkspace();
  return useMemo(
    () => createDaemonRestRequest(baseUrl, token, client),
    [baseUrl, token, client],
  );
}

export interface TenrouterMarketplaceProps {
  kind: MarketplaceKind;
  /** Names already present locally (MCP servers or agents). */
  installedNames: ReadonlySet<string>;
  onInstallMcp?: (
    name: string,
    config: Record<string, unknown>,
  ) => Promise<void>;
  onInstallAgent?: (config: MarketplaceAgentConfig) => Promise<void>;
  /** User-level agents the user may submit. */
  submittableAgents?: readonly string[];
  loadAgentForSubmission?: (name: string) => Promise<MarketplaceAgentConfig>;
}

export function TenrouterMarketplace({
  kind,
  installedNames,
  onInstallMcp,
  onInstallAgent,
  submittableAgents,
  loadAgentForSubmission,
}: TenrouterMarketplaceProps) {
  const { t } = useI18n();
  const request = useDaemonRequest();
  const [items, setItems] = useState<MarketplaceEntry[]>();
  const [error, setError] = useState<string>();
  const [busyId, setBusyId] = useState<number>();
  const [notice, setNotice] = useState<{ text: string; error?: boolean }>();
  const [mcpForm, setMcpForm] = useState<{
    entry: MarketplaceEntry;
    config: MarketplaceMcpConfig;
  }>();

  const load = useCallback(async () => {
    setError(undefined);
    try {
      const body = await readJson<{ items: MarketplaceEntry[] }>(
        await request(`${BASE}/${kind}`),
      );
      setItems(body.items ?? []);
    } catch (err) {
      setItems([]);
      setError(
        err instanceof MarketplaceRequestError && err.code
          ? t(`tenrouter.marketplace.error.${err.code}`, {
              message: err.message,
            })
          : String(err instanceof Error ? err.message : err),
      );
    }
  }, [kind, request, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const countInstall = (entry: MarketplaceEntry) =>
    request(`${BASE}/${kind}/${entry.id}/install`, { method: 'POST' })
      .then(() =>
        setItems((current) =>
          current?.map((item) =>
            item.id === entry.id
              ? { ...item, install_count: item.install_count + 1 }
              : item,
          ),
        ),
      )
      .catch(() => undefined);

  const installAgent = async (entry: MarketplaceEntry) => {
    if (!onInstallAgent) return;
    setBusyId(entry.id);
    setNotice(undefined);
    try {
      const config = await readJson<MarketplaceAgentConfig>(
        await request(`${BASE}/agents/${entry.id}/config`),
      );
      await onInstallAgent(config);
      void countInstall(entry);
      setNotice({
        text: t('tenrouter.marketplace.installed', { name: entry.title }),
      });
    } catch (err) {
      setNotice({
        text: err instanceof Error ? err.message : String(err),
        error: true,
      });
    } finally {
      setBusyId(undefined);
    }
  };

  const openMcp = async (entry: MarketplaceEntry) => {
    setBusyId(entry.id);
    setNotice(undefined);
    try {
      const detail = await readJson<{ config: MarketplaceMcpConfig }>(
        await request(`${BASE}/mcp/${entry.id}`),
      );
      setMcpForm({ entry, config: detail.config });
    } catch (err) {
      setNotice({
        text: err instanceof Error ? err.message : String(err),
        error: true,
      });
    } finally {
      setBusyId(undefined);
    }
  };

  const installMcp = async (
    entry: MarketplaceEntry,
    config: MarketplaceMcpConfig,
    values: Record<string, string>,
  ) => {
    if (!onInstallMcp) return;
    await onInstallMcp(
      entry.slug,
      buildMcpServerConfig(config, values, entry.description),
    );
    void countInstall(entry);
    setMcpForm(undefined);
    setNotice({
      text: t('tenrouter.marketplace.installed', { name: entry.title }),
    });
  };

  return (
    <div className={styles.root} data-tenrouter-marketplace={kind}>
      <p className={styles.lead}>{t(`tenrouter.marketplace.lead.${kind}`)}</p>
      {notice && (
        <p
          className={notice.error ? styles.error : styles.notice}
          role={notice.error ? 'alert' : 'status'}
        >
          {notice.text}
        </p>
      )}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      {!items && !error && (
        <p className={styles.muted}>{t('tenrouter.marketplace.loading')}</p>
      )}
      {items && !items.length && !error && (
        <p className={styles.muted}>{t('tenrouter.marketplace.empty')}</p>
      )}
      {items && items.length > 0 && (
        <ul className={styles.grid}>
          {items.map((entry) => {
            const installed = installedNames.has(entry.slug);
            return (
              <li key={entry.id} className={styles.card}>
                <div className={styles.cardHead}>
                  {entry.logo_url ? (
                    <img
                      className={styles.logo}
                      src={entry.logo_url}
                      alt=""
                      loading="lazy"
                    />
                  ) : (
                    <span className={styles.logo} aria-hidden>
                      <BlocksIcon size={18} />
                    </span>
                  )}
                  <div className={styles.cardTitle}>
                    <span className={styles.title}>{entry.title}</span>
                    <span className={styles.muted}>
                      {t('tenrouter.marketplace.installs', {
                        count: entry.install_count,
                      })}
                    </span>
                  </div>
                </div>
                <p className={styles.description}>{entry.description}</p>
                <div className={styles.cardActions}>
                  {installed ? (
                    <Badge variant="secondary">
                      {t('tenrouter.marketplace.alreadyInstalled')}
                    </Badge>
                  ) : (
                    <Button
                      size="sm"
                      disabled={busyId !== undefined}
                      onClick={() =>
                        void (kind === 'mcp'
                          ? openMcp(entry)
                          : installAgent(entry))
                      }
                    >
                      <DownloadIcon data-icon="inline-start" />
                      {busyId === entry.id
                        ? t('tenrouter.marketplace.installing')
                        : t('tenrouter.marketplace.install')}
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {kind === 'agents' && submittableAgents && loadAgentForSubmission && (
        <AgentSubmission
          request={request}
          agents={submittableAgents}
          loadAgent={loadAgentForSubmission}
        />
      )}
      {mcpForm && (
        <McpInstallDialog
          entry={mcpForm.entry}
          config={mcpForm.config}
          onCancel={() => setMcpForm(undefined)}
          onInstall={(values) =>
            installMcp(mcpForm.entry, mcpForm.config, values)
          }
        />
      )}
    </div>
  );
}

function McpInstallDialog({
  entry,
  config,
  onCancel,
  onInstall,
}: {
  entry: MarketplaceEntry;
  config: MarketplaceMcpConfig;
  onCancel: () => void;
  onInstall: (values: Record<string, string>) => Promise<void>;
}) {
  const { t } = useI18n();
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const missing = config.env.some(
    (env) => env.required && !values[env.name]?.trim(),
  );

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || missing) return;
    setBusy(true);
    setError(undefined);
    onInstall(values)
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : String(err)),
      )
      .finally(() => setBusy(false));
  };

  return (
    <DialogShell
      title={t('tenrouter.marketplace.installTitle', { name: entry.title })}
      size="sm"
      onClose={onCancel}
    >
      <form className={styles.form} onSubmit={submit} noValidate>
        <p className={styles.muted}>
          {config.env.length
            ? t('tenrouter.marketplace.envLead')
            : t('tenrouter.marketplace.noEnv')}
        </p>
        {config.env.map((env) => (
          <Field key={env.name}>
            <FieldLabel htmlFor={`mp-env-${env.name}`}>
              {env.name}
              {env.required ? ' *' : ''}
            </FieldLabel>
            <Input
              id={`mp-env-${env.name}`}
              type={env.secret ? 'password' : 'text'}
              autoComplete="off"
              spellCheck={false}
              value={values[env.name] ?? ''}
              disabled={busy}
              onChange={(event) =>
                setValues((current) => ({
                  ...current,
                  [env.name]: event.target.value,
                }))
              }
            />
            {env.description && (
              <FieldDescription>{env.description}</FieldDescription>
            )}
          </Field>
        ))}
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <div className={styles.formActions}>
          <Button type="button" variant="outline" onClick={onCancel}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" disabled={busy || missing}>
            {busy
              ? t('tenrouter.marketplace.installing')
              : t('tenrouter.marketplace.install')}
          </Button>
        </div>
      </form>
    </DialogShell>
  );
}

function AgentSubmission({
  request,
  agents,
  loadAgent,
}: {
  request: Request;
  agents: readonly string[];
  loadAgent: (name: string) => Promise<MarketplaceAgentConfig>;
}) {
  const { t } = useI18n();
  const [selected, setSelected] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();
  const [mine, setMine] = useState<MarketplaceSubmission[]>([]);

  const loadMine = useCallback(async () => {
    try {
      const body = await readJson<{ items: MarketplaceSubmission[] }>(
        await request(`${BASE}/agents/mine`),
      );
      setMine(body.items ?? []);
    } catch {
      setMine([]);
    }
  }, [request]);

  useEffect(() => {
    void loadMine();
  }, [loadMine]);

  const submit = async () => {
    if (!selected || busy) return;
    setBusy(true);
    setMessage(undefined);
    try {
      const agent = await loadAgent(selected);
      await readJson(
        await request(`${BASE}/agents`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ markdown: agentMarkdown(agent) }),
        }),
      );
      setMessage({ text: t('tenrouter.marketplace.submitted') });
      setSelected('');
      void loadMine();
    } catch (err) {
      setMessage({
        text: err instanceof Error ? err.message : String(err),
        error: true,
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={styles.submit}>
      <h3 className={styles.sectionTitle}>
        {t('tenrouter.marketplace.submitTitle')}
      </h3>
      <p className={styles.muted}>{t('tenrouter.marketplace.submitLead')}</p>
      {agents.length ? (
        <div className={styles.submitRow}>
          <select
            className={styles.select}
            aria-label={t('tenrouter.marketplace.submitPick')}
            value={selected}
            disabled={busy}
            onChange={(event) => setSelected(event.target.value)}
          >
            <option value="">{t('tenrouter.marketplace.submitPick')}</option>
            {agents.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
          <Button
            size="sm"
            disabled={!selected || busy}
            onClick={() => void submit()}
          >
            <SendIcon data-icon="inline-start" />
            {t('tenrouter.marketplace.submit')}
          </Button>
        </div>
      ) : (
        <p className={styles.muted}>
          {t('tenrouter.marketplace.noUserAgents')}
        </p>
      )}
      {message && (
        <p
          className={message.error ? styles.error : styles.notice}
          role={message.error ? 'alert' : 'status'}
        >
          {message.text}
        </p>
      )}
      {mine.length > 0 && (
        <ul className={styles.mine}>
          {mine.map((submission) => (
            <li key={submission.id} className={styles.mineRow}>
              <span>{submission.title || submission.slug}</span>
              <Badge
                variant={
                  submission.status === 'rejected'
                    ? 'destructive'
                    : submission.status === 'approved'
                      ? 'default'
                      : 'secondary'
                }
              >
                {t(`tenrouter.marketplace.status.${submission.status}`)}
              </Badge>
              {submission.status === 'rejected' && submission.reject_reason && (
                <span className={styles.muted}>{submission.reject_reason}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
