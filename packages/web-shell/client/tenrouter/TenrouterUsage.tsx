/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

import { GaugeIcon, RefreshCwIcon } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useWorkspace } from '@qwen-code/web-shell/daemon-react-sdk';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '../components/ui/popover';
import { createDaemonRestRequest } from '../daemon/rest-request.js';
import { useI18n } from '../i18n';
import {
  clampPercent,
  msUntilMidnight,
  platformWindows,
  splitDuration,
  usageErrorKind,
  type TenrouterUsage,
  type UsageErrorKind,
  type UsagePlatform,
} from './usage';
import styles from './TenrouterUsage.module.css';

const REFRESH_MS = 60_000;

type Translate = ReturnType<typeof useI18n>['t'];

function useTenrouterUsage(active: boolean) {
  const { baseUrl, token, client } = useWorkspace();
  const [usage, setUsage] = useState<TenrouterUsage>();
  const [error, setError] = useState<UsageErrorKind>();
  const [loading, setLoading] = useState(false);
  const requestId = useRef(0);

  const load = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);
    try {
      const response = await createDaemonRestRequest(
        baseUrl,
        token,
        client,
      )('/workspace/tenrouter/usage');
      if (id !== requestId.current) return;
      if (!response.ok) {
        setError(usageErrorKind(response.status));
        return;
      }
      setUsage((await response.json()) as TenrouterUsage);
      setError(undefined);
    } catch {
      if (id === requestId.current) setError('unavailable');
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [baseUrl, token, client]);

  useEffect(() => {
    if (!active) return;
    const pending = requestId;
    void load();
    const timer = window.setInterval(() => void load(), REFRESH_MS);
    return () => {
      window.clearInterval(timer);
      pending.current++;
      setLoading(false);
    };
  }, [active, load]);

  return { usage, error, loading, reload: load };
}

function resetLabel(ms: number, t: Translate): string {
  const { hours, minutes } = splitDuration(ms);
  return t('tenrouter.usage.resetsIn', { hours, minutes });
}

function Meter({
  label,
  percent,
  detail,
}: {
  label: string;
  percent: number;
  detail?: string;
}) {
  const value = clampPercent(percent);
  return (
    <div className={styles.meter}>
      <div className={styles.meterRow}>
        <span>{label}</span>
        <span className={styles.meterValue}>{Math.round(value)}%</span>
      </div>
      <div
        className={styles.track}
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(value)}
      >
        <div
          className={styles.fill}
          data-level={value >= 90 ? 'high' : value >= 70 ? 'mid' : 'low'}
          style={{ width: `${value}%` }}
        />
      </div>
      {detail && <span className={styles.detail}>{detail}</span>}
    </div>
  );
}

function PlatformBlock({
  platform,
  tz,
  now,
  t,
}: {
  platform: UsagePlatform;
  tz: string;
  now: Date;
  t: Translate;
}) {
  const nameKey = `tenrouter.usage.platform.${platform.platform}`;
  const translated = t(nameKey);
  const name = translated === nameKey ? platform.platform : translated;
  let body;
  if (platform.tokens) {
    const { spent, limit } = platform.tokens;
    body = (
      <Meter
        label={t('tenrouter.usage.tokens', {
          spent: spent.toLocaleString(),
          limit: limit.toLocaleString(),
        })}
        percent={limit > 0 ? (spent / limit) * 100 : 0}
        detail={resetLabel(msUntilMidnight(tz, now), t)}
      />
    );
  } else {
    const windows = platformWindows(platform);
    const activeSlot = platform.slots.find((slot) => slot.active);
    if (windows.length) {
      body = windows.map((window) => (
        <Meter
          key={window.key}
          label={window.label}
          percent={window.utilization_percent}
          detail={
            window.resets_at
              ? resetLabel(Date.parse(window.resets_at) - now.getTime(), t)
              : undefined
          }
        />
      ));
    } else if (activeSlot?.free_percent !== undefined) {
      body = (
        <Meter
          label={t('tenrouter.usage.window')}
          percent={100 - activeSlot.free_percent}
        />
      );
    } else {
      body = (
        <span className={styles.detail}>
          {platform.claimed
            ? t('tenrouter.usage.noWindow')
            : t('tenrouter.usage.notUsedToday')}
        </span>
      );
    }
  }
  return (
    <section className={styles.platform} data-platform={platform.platform}>
      <h3 className={styles.platformName}>{name}</h3>
      {body}
    </section>
  );
}

export function TenrouterUsagePanel({
  usage,
  error,
  loading,
  onReload,
}: {
  usage?: TenrouterUsage;
  error?: UsageErrorKind;
  loading: boolean;
  onReload: () => void;
}) {
  const { t } = useI18n();
  const now = new Date();
  return (
    <div className={styles.panel} data-tenrouter-usage>
      <header className={styles.header}>
        <span className={styles.title}>{t('tenrouter.usage.title')}</span>
        <button
          type="button"
          className={styles.reload}
          aria-label={t('tenrouter.usage.refresh')}
          disabled={loading}
          onClick={onReload}
        >
          <RefreshCwIcon size={14} data-spinning={loading || undefined} />
        </button>
      </header>
      {error && (
        <p className={styles.error} role="alert">
          {t(`tenrouter.usage.error.${error}`)}
        </p>
      )}
      {!usage && !error && (
        <p className={styles.detail}>{t('tenrouter.usage.loading')}</p>
      )}
      {usage && (
        <>
          <p className={styles.summary}>
            {t('tenrouter.usage.summary', {
              key: usage.key_name,
              usd: usage.spent_today_usd.toFixed(2),
              requests: usage.requests,
            })}
          </p>
          {usage.platforms.map((platform) => (
            <PlatformBlock
              key={platform.platform}
              platform={platform}
              tz={usage.tz}
              now={now}
              t={t}
            />
          ))}
        </>
      )}
    </div>
  );
}

export function TenrouterUsageControl({
  triggerClassName,
}: {
  triggerClassName: string;
}) {
  const { t, isRtl } = useI18n();
  const [open, setOpen] = useState(false);
  const { usage, error, loading, reload } = useTenrouterUsage(open);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={triggerClassName}
          aria-label={t('tenrouter.usage.title')}
          title={t('tenrouter.usage.title')}
          data-tenrouter-usage-trigger
        >
          <GaugeIcon size={16} strokeWidth={1.2} />
        </button>
      </PopoverTrigger>
      <PopoverContent
        side={isRtl ? 'left' : 'right'}
        align="end"
        sideOffset={8}
        className={styles.popover}
      >
        <TenrouterUsagePanel
          usage={usage}
          error={error}
          loading={loading}
          onReload={() => void reload()}
        />
      </PopoverContent>
    </Popover>
  );
}
