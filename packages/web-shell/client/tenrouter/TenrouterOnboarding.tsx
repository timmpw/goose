/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, type MouseEvent } from 'react';
import { AuthMessage } from '../components/messages/AuthMessage';
import { useI18n } from '../i18n';
import { isDesktopShell, openExternalUrl } from '../utils/externalOpen';
import styles from './TenrouterOnboarding.module.css';

export const TENROUTER_HUB_URL = 'https://10r.sokolov.io';

interface TenrouterOnboardingProps {
  onMessage: (text: string, type?: 'status' | 'error') => void;
  onChatProviderConfigured?: () => void;
}

export function TenrouterOnboarding({
  onMessage,
  onChatProviderConfigured,
}: TenrouterOnboardingProps) {
  const { t } = useI18n();
  const [openFailed, setOpenFailed] = useState(false);

  const openHub = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!isDesktopShell()) return;
    event.preventDefault();
    setOpenFailed(false);
    openExternalUrl(TENROUTER_HUB_URL).catch(() => setOpenFailed(true));
  };

  return (
    <section className={styles.card} aria-labelledby="tenrouter-onboarding">
      <header>
        <h2 id="tenrouter-onboarding" className={styles.title}>
          {t('tenrouter.onboarding.title')}
        </h2>
        <p className={styles.lead}>{t('tenrouter.onboarding.lead')}</p>
      </header>
      <ol className={styles.steps}>
        <li className={styles.step}>
          <span className={styles.number}>1</span>
          <div className={styles.stepBody}>
            <span className={styles.stepTitle}>
              {t('tenrouter.onboarding.step1.title')}
            </span>
            <p className={styles.hint}>
              {t('tenrouter.onboarding.step1.body')}
            </p>
            <a
              className={styles.link}
              href={TENROUTER_HUB_URL}
              target="_blank"
              rel="noreferrer"
              onClick={openHub}
            >
              {t('tenrouter.onboarding.step1.link')}
            </a>
            {openFailed && (
              <span className={styles.error} role="alert">
                {t('tenrouter.onboarding.openFailed')}
              </span>
            )}
          </div>
        </li>
        <li className={styles.step}>
          <span className={styles.number}>2</span>
          <div className={styles.stepBody}>
            <span className={styles.stepTitle}>
              {t('tenrouter.onboarding.step2.title')}
            </span>
            <AuthMessage
              onMessage={onMessage}
              onChatProviderConfigured={onChatProviderConfigured}
              onClose={() => {}}
            />
          </div>
        </li>
      </ol>
    </section>
  );
}
