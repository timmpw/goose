/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  AlertCircleIcon,
  CheckIcon,
  CopyIcon,
  RotateCcwIcon,
} from 'lucide-react';
import { Button } from '../components/ui/button';
import { useCopiedFlash } from '../hooks/useCopiedFlash';
import { useI18n } from '../i18n';
import {
  warnClipboardWriteFailure,
  writeClipboardText,
} from '../utils/clipboard';
import { parseProviderError } from './providerError';
import styles from './ProviderErrorBanner.module.css';

/** A failed turn as a banner: what went wrong, the provider's words, Retry. */
export function ProviderErrorBanner({
  content,
  errorKind,
  onRetry,
}: {
  content: string;
  errorKind?: string;
  onRetry?: () => void;
}) {
  const { t } = useI18n();
  const [copied, flashCopied] = useCopiedFlash();
  const error = parseProviderError(content, errorKind);
  const meta = [error.code, error.requestId].filter(Boolean).join(' · ');

  return (
    <div
      className={styles.banner}
      role="alert"
      data-tenrouter-error-banner={error.category}
    >
      <AlertCircleIcon className={styles.icon} aria-hidden="true" />
      <div className={styles.body}>
        <div className={styles.title}>
          {t(`tenrouter.error.title.${error.category}`)}
        </div>
        {error.detail && <pre className={styles.detail}>{error.detail}</pre>}
        {meta && <div className={styles.meta}>{meta}</div>}
        <div className={styles.actions} data-web-shell-message-actions>
          {onRetry && (
            <Button
              type="button"
              size="sm"
              title={t('retry.hint')}
              onClick={onRetry}
            >
              <RotateCcwIcon aria-hidden="true" data-icon="inline-start" />
              {t('tenrouter.error.retry')}
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            data-tenrouter-error-copy=""
            onClick={() => {
              void writeClipboardText(content)
                .then(flashCopied)
                .catch(warnClipboardWriteFailure);
            }}
          >
            {copied ? (
              <CheckIcon aria-hidden="true" data-icon="inline-start" />
            ) : (
              <CopyIcon aria-hidden="true" data-icon="inline-start" />
            )}
            {t(copied ? 'tenrouter.error.copied' : 'tenrouter.error.copy')}
          </Button>
        </div>
      </div>
    </div>
  );
}
