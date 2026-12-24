/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { DownloadIcon, RefreshCwIcon, XIcon } from 'lucide-react';
import { Button } from '../components/ui/button';
import { useI18n } from '../i18n';
import {
  type DesktopUpdateController,
  type DesktopUpdateStatus,
  useDesktopUpdate,
} from './updateStatus';
import styles from './DesktopUpdate.module.css';

/** "Update ready" card; an ignored update still installs on quit. */
export function DesktopUpdateBanner({
  controller,
}: {
  controller?: DesktopUpdateController;
}) {
  const { t } = useI18n();
  const own = useDesktopUpdate();
  const { snapshot, installNow, installError } = controller ?? own;
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [installing, setInstalling] = useState(false);
  const status = snapshot?.status;
  if (!status || status.state !== 'ready' || dismissed === status.version) {
    return null;
  }

  return (
    <div
      className={styles.banner}
      role="status"
      data-tenrouter-update-banner={status.version}
    >
      <DownloadIcon className={styles.icon} aria-hidden="true" />
      <div className={styles.body}>
        <div className={styles.title}>
          {t('tenrouter.update.readyTitle', { version: status.version })}
        </div>
        <div className={styles.hint}>
          {installError ?? t('tenrouter.update.readyHint')}
        </div>
        <div className={styles.actions}>
          <Button
            type="button"
            size="sm"
            disabled={installing}
            onClick={() => {
              setInstalling(true);
              void installNow().finally(() => setInstalling(false));
            }}
          >
            <RefreshCwIcon aria-hidden="true" data-icon="inline-start" />
            {t('tenrouter.update.restart')}
          </Button>
        </div>
      </div>
      <button
        type="button"
        className={styles.close}
        aria-label={t('tenrouter.update.later')}
        title={t('tenrouter.update.later')}
        onClick={() => setDismissed(status.version)}
      >
        <XIcon aria-hidden="true" />
      </button>
    </div>
  );
}

function statusText(
  t: ReturnType<typeof useI18n>['t'],
  status: DesktopUpdateStatus,
): string {
  switch (status.state) {
    case 'checking':
      return t('tenrouter.update.status.checking');
    case 'upToDate':
      return t('tenrouter.update.status.upToDate');
    case 'downloading':
      return status.percent === null
        ? t('tenrouter.update.status.downloading', { version: status.version })
        : t('tenrouter.update.status.downloadingPercent', {
            version: status.version,
            percent: status.percent,
          });
    case 'ready':
      return t('tenrouter.update.readyTitle', { version: status.version });
    case 'installing':
      return t('tenrouter.update.status.installing', {
        version: status.version,
      });
    case 'error':
      return t('tenrouter.update.status.error', { message: status.message });
    default:
      return t('tenrouter.update.status.idle');
  }
}

/** Settings → About-style block: version, status, check / install. */
export function DesktopUpdateSection() {
  const { t } = useI18n();
  const { snapshot, checkNow, installNow, installError } = useDesktopUpdate();
  const [busy, setBusy] = useState(false);
  if (!snapshot) return null;
  const { status } = snapshot;
  const working =
    busy ||
    status.state === 'checking' ||
    status.state === 'downloading' ||
    status.state === 'installing';

  return (
    <section className={styles.section} data-tenrouter-update-section="">
      <div className={styles.sectionHeader}>
        <div>
          <div className={styles.sectionTitle}>
            {t('tenrouter.update.sectionTitle')}
          </div>
          <div className={styles.hint}>
            {t('tenrouter.update.currentVersion', {
              version: snapshot.currentVersion,
            })}
          </div>
        </div>
        {status.state === 'ready' ? (
          <Button
            type="button"
            size="sm"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              void installNow().finally(() => setBusy(false));
            }}
          >
            <RefreshCwIcon aria-hidden="true" data-icon="inline-start" />
            {t('tenrouter.update.restart')}
          </Button>
        ) : (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={working}
            onClick={() => {
              setBusy(true);
              void checkNow().finally(() => setBusy(false));
            }}
          >
            {t('tenrouter.update.checkNow')}
          </Button>
        )}
      </div>
      <div className={styles.hint} data-tenrouter-update-status={status.state}>
        {installError ?? statusText(t, status)}
      </div>
    </section>
  );
}
