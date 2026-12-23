/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ReactNode } from 'react';
import styles from './PickerEffortRow.module.css';

/** The reasoning-effort slider pinned under the desktop model list. */
export function PickerEffortRow({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <div className={styles.row} data-tenrouter-picker-effort="">
      {children}
    </div>
  );
}
