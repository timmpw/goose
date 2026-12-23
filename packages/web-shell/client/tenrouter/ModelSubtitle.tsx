/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

import { useI18n } from '../i18n';
import { modelSubtitleKey } from './modelDisplay';

export function ModelSubtitle({
  modelId,
  className,
}: {
  modelId: string;
  className?: string;
}) {
  const { t } = useI18n();
  const key = modelSubtitleKey(modelId);
  if (!key) return null;
  return (
    <span className={className} data-tenrouter-model-subtitle="">
      {t(key)}
    </span>
  );
}
