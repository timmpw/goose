/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

export interface UsageWindow {
  key: string;
  label: string;
  utilization_percent: number;
  resets_at?: string;
}

export interface UsagePlatform {
  platform: string;
  multiplier: number;
  claimed: boolean;
  windows?: UsageWindow[];
  slots: Array<{
    held: boolean;
    active: boolean;
    windows?: UsageWindow[];
    free_percent?: number;
  }>;
  tokens?: { spent: number; limit: number };
}

export interface TenrouterUsage {
  key_name: string;
  spent_today_usd: number;
  requests: number;
  in: number;
  out: number;
  tz: string;
  platforms: UsagePlatform[];
}

export type UsageErrorKind = 'notConfigured' | 'invalid' | 'unavailable';

export function usageErrorKind(status: number): UsageErrorKind {
  if (status === 404) return 'notConfigured';
  if (status === 401) return 'invalid';
  return 'unavailable';
}

export function platformWindows(platform: UsagePlatform): UsageWindow[] {
  if (platform.windows?.length) return platform.windows;
  return platform.slots.find((slot) => slot.active)?.windows ?? [];
}

export function msUntilMidnight(timeZone: string, now: Date): number {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(now);
  } catch {
    return msUntilMidnight('UTC', now);
  }
  const get = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value ?? 0);
  const elapsed = get('hour') * 3600 + get('minute') * 60 + get('second');
  return (86_400 - elapsed) * 1000;
}

export function splitDuration(ms: number): { hours: number; minutes: number } {
  const totalMinutes = Math.max(1, Math.ceil(ms / 60_000));
  return {
    hours: Math.floor(totalMinutes / 60),
    minutes: totalMinutes % 60,
  };
}

export function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, value));
}
