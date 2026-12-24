// @vitest-environment jsdom
/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../i18n';
import { cleanupReact, mountReact } from '../test/reactHarness';
import { TenrouterUsagePanel } from './TenrouterUsage';
import { msUntilMidnight, splitDuration, type TenrouterUsage } from './usage';

afterEach(() => {
  cleanupReact();
  vi.useRealTimers();
});

const usage: TenrouterUsage = {
  key_name: 'laptop',
  spent_today_usd: 3.456,
  requests: 12,
  in: 0,
  out: 0,
  tz: 'UTC',
  platforms: [
    {
      platform: 'claude',
      multiplier: 1,
      claimed: true,
      windows: [
        {
          key: 'five_hour',
          label: '5h',
          utilization_percent: 42,
          resets_at: '2026-12-24T12:30:00Z',
        },
      ],
      slots: [{ held: true, active: true }],
    },
    {
      platform: 'openai',
      multiplier: 1,
      claimed: true,
      slots: [],
      tokens: { spent: 250, limit: 1000 },
    },
    { platform: 'glm', multiplier: 1, claimed: false, slots: [] },
  ],
};

function mount(props: Parameters<typeof TenrouterUsagePanel>[0]) {
  return mountReact(
    <I18nProvider language="ru">
      <TenrouterUsagePanel {...props} />
    </I18nProvider>,
  );
}

describe('TenrouterUsagePanel', () => {
  it('shows windows, token quota and reset times per platform', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-24T10:00:00Z'));
    const container = mount({ usage, loading: false, onReload: () => {} });
    const text = container.textContent ?? '';
    expect(text).toContain('Ключ «laptop» · запросов сегодня: 12');
    expect(text).not.toContain('$');
    const claude = container.querySelector('[data-platform="claude"]')!;
    expect(claude.textContent).toContain('42%');
    expect(claude.textContent).toContain('Сброс через 2 ч 30 мин');
    const openai = container.querySelector('[data-platform="openai"]')!;
    expect(openai.textContent).toContain('25%');
    expect(openai.textContent).toContain('Сброс через 14 ч 0 мин');
    expect(
      container.querySelector('[data-platform="glm"]')!.textContent,
    ).toContain('Сегодня не использовался.');
  });

  it('explains a missing key', () => {
    const container = mount({
      error: 'notConfigured',
      loading: false,
      onReload: () => {},
    });
    expect(container.querySelector('[role="alert"]')!.textContent).toBe(
      'Подключите ключ 10Router, чтобы видеть лимиты.',
    );
  });
});

describe('usage helpers', () => {
  it('counts down to midnight in the key timezone', () => {
    const now = new Date('2026-12-24T20:00:00Z');
    expect(msUntilMidnight('UTC', now)).toBe(4 * 3600_000);
    expect(msUntilMidnight('Europe/Moscow', now)).toBe(3600_000);
  });

  it('rounds durations up to whole minutes', () => {
    expect(splitDuration(61_000)).toEqual({ hours: 0, minutes: 2 });
    expect(splitDuration(3 * 3600_000)).toEqual({ hours: 3, minutes: 0 });
  });
});
