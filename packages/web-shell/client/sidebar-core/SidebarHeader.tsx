/**
 * @license
 * Copyright 2026 Qwen Team
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, type ReactNode } from 'react';
import { useBrand, useBrandName } from '../brandContext';
import { TenRouterMark } from '../brand/TenRouterMark';
import type { WebShellTheme } from '../themeContext';
import styles from '../components/sidebar/WebShellSidebar.module.css';

function BrandLogoImage({ dataUri }: { dataUri: string }) {
  // A data URI the browser cannot decode (malformed XML, an xmlns-less root)
  // fires `error` and otherwise leaves a blank 28x28 box where the product mark
  // was. Fall back to the built-in mark — the same outcome a daemon-rejected
  // logo produces — instead of rendering nothing. But warn first: this is the
  // one failure the daemon's checks cannot see (it validates the root tag
  // only, never parses the body), so without a signal the white-labeled shell
  // silently shows the built-in mark beside the operator's own name forever.
  const [failed, setFailed] = useState(false);
  if (failed) {
    return <TenRouterMark />;
  }
  return (
    <img
      src={dataUri}
      alt=""
      onError={() => {
        console.warn(
          '[web-shell] brand logo could not be rendered; falling back to the built-in mark',
        );
        setFailed(true);
      }}
    />
  );
}

export interface SidebarHeaderProps {
  leading?: ReactNode;
  /** Host-provided replacement for the whole brand row content. */
  brandingRender?: () => ReactNode;
  /** Kept for host compatibility; the built-in mark follows `--brand`. */
  theme: WebShellTheme;
  showBrandName: boolean;
  /** Host controls rendered on the trailing side (activity, search, …). */
  actions?: ReactNode;
}

/**
 * Shared sidebar brand header row. Brand identity resolves through the
 * backend-free brand context; a host may replace the row content entirely or
 * append its own actions.
 */
export function SidebarHeader({
  leading,
  brandingRender,
  showBrandName,
  actions,
}: SidebarHeaderProps) {
  const brand = useBrand();
  const brandName = useBrandName();
  return (
    <div className={styles.topRow}>
      {leading}
      {brandingRender ? (
        brandingRender()
      ) : (
        <>
          <span className={styles.brandLogo} aria-hidden="true">
            {brand.logo ||
              (brand.logoDataUri ? (
                // `key` remounts on a new URI: after one decode
                // failure, the failed state must not stick to the
                // next logo.
                <BrandLogoImage
                  key={brand.logoDataUri}
                  dataUri={brand.logoDataUri}
                />
              ) : (
                <TenRouterMark />
              ))}
          </span>
          {showBrandName && (
            <span className={styles.brandName}>{brandName}</span>
          )}
        </>
      )}
      <div className={styles.topRowActions}>{actions}</div>
    </div>
  );
}
