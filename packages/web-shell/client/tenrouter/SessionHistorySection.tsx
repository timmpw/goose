/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

import { useMemo, useState } from 'react';
import { HistoryIcon, LayoutGridIcon, Trash2Icon } from 'lucide-react';
import type { DaemonSessionSummary } from '@qwen-code/sdk/daemon';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { useI18n } from '../i18n';
import { useWebShellSessions } from '../session-catalog/session-catalog-hooks';
import { formatRelativeTime } from '../utils/formatRelativeTime';
import styles from './SessionHistorySection.module.css';

const HISTORY_PAGE_SIZE = 200;

function sessionTime(session: DaemonSessionSummary): string | undefined {
  return session.updatedAt ?? session.recencyAt ?? session.createdAt;
}

/**
 * Settings ▸ Session history: every conversation of the workspace in one
 * searchable list, opened or deleted in place.
 */
export function SessionHistorySection({
  currentSessionId,
  onOpenSession,
  onCurrentSessionRemoved,
  onOpenOverview,
}: {
  currentSessionId?: string;
  onOpenSession: (sessionId: string, workspaceCwd: string) => void;
  onCurrentSessionRemoved?: (removed: {
    sessionId: string;
    workspaceCwd: string;
  }) => unknown;
  onOpenOverview?: () => void;
}) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState(false);
  const { sessions, loading, error, reload, deleteSession } =
    useWebShellSessions({
      autoLoad: true,
      pageSize: HISTORY_PAGE_SIZE,
      archiveState: 'active',
      sortBy: 'updatedAt',
    });

  const untitled = t('tenrouter.history.untitled');
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const list = (sessions ?? []).filter((session) => !session.parentSessionId);
    if (!needle) return list;
    return list.filter((session) =>
      (session.displayName || untitled).toLowerCase().includes(needle),
    );
  }, [query, sessions, untitled]);

  const handleDelete = async (session: DaemonSessionSummary) => {
    if (pendingDelete !== session.sessionId) {
      setPendingDelete(session.sessionId);
      return;
    }
    setPendingDelete(null);
    setDeleteError(false);
    let removed = false;
    try {
      removed = Boolean(await deleteSession(session.sessionId));
    } catch {
      removed = false;
    }
    if (!removed) {
      setDeleteError(true);
      return;
    }
    if (session.sessionId === currentSessionId) {
      void onCurrentSessionRemoved?.({
        sessionId: session.sessionId,
        workspaceCwd: session.workspaceCwd,
      });
    }
  };

  return (
    <div className={styles.section} data-tenrouter-session-history="">
      <h2 className={styles.heading}>
        <HistoryIcon size={18} aria-hidden="true" />
        {t('settings.category.History')}
      </h2>
      <p className={styles.description}>{t('tenrouter.history.description')}</p>
      <div className={styles.toolbar}>
        <Input
          type="search"
          value={query}
          placeholder={t('tenrouter.history.search')}
          aria-label={t('tenrouter.history.search')}
          onChange={(event) => setQuery(event.target.value)}
        />
        {onOpenOverview && (
          <Button type="button" variant="outline" onClick={onOpenOverview}>
            <LayoutGridIcon aria-hidden="true" data-icon="inline-start" />
            {t('tenrouter.history.openOverview')}
          </Button>
        )}
      </div>
      {deleteError && (
        <p className={styles.error} role="alert">
          {t('tenrouter.history.deleteFailed')}
        </p>
      )}
      {error && !sessions?.length ? (
        <div className={styles.status} role="alert">
          <span>{t('tenrouter.history.loadFailed')}</span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void reload({ interactive: true })}
          >
            {t('tenrouter.history.retry')}
          </Button>
        </div>
      ) : loading && !sessions?.length ? (
        <div className={styles.status} role="status">
          {t('tenrouter.history.loading')}
        </div>
      ) : visible.length === 0 ? (
        <div className={styles.status} role="status">
          {query.trim()
            ? t('tenrouter.history.noMatch', { query: query.trim() })
            : t('tenrouter.history.empty')}
        </div>
      ) : (
        <>
          <div className={styles.count}>
            {t('tenrouter.history.count', { count: visible.length })}
          </div>
          <ul className={styles.list}>
            {visible.map((session) => {
              const title = session.displayName || untitled;
              const time = sessionTime(session);
              const confirming = pendingDelete === session.sessionId;
              return (
                <li
                  key={session.sessionId}
                  className={styles.row}
                  data-current={
                    session.sessionId === currentSessionId ? '' : undefined
                  }
                >
                  <button
                    type="button"
                    className={styles.open}
                    aria-label={t('tenrouter.history.open', { title })}
                    onClick={() =>
                      onOpenSession(session.sessionId, session.workspaceCwd)
                    }
                  >
                    <span className={styles.title}>{title}</span>
                    {time && (
                      <span className={styles.time}>
                        {formatRelativeTime(time, t)}
                      </span>
                    )}
                  </button>
                  <Button
                    type="button"
                    size={confirming ? 'sm' : 'icon-sm'}
                    variant={confirming ? 'destructive' : 'ghost'}
                    className={confirming ? undefined : styles.delete}
                    aria-label={t('tenrouter.history.delete', { title })}
                    title={t('tenrouter.history.delete', { title })}
                    onBlur={() => {
                      if (confirming) setPendingDelete(null);
                    }}
                    onClick={() => void handleDelete(session)}
                  >
                    <Trash2Icon aria-hidden="true" />
                    {confirming && t('tenrouter.history.confirmDelete')}
                  </Button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
