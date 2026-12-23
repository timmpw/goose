// @vitest-environment jsdom
/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../i18n';
import { SystemMessage } from '../components/messages/SystemMessage';
import { cleanupReact, mountReact } from '../test/reactHarness';
import { ProviderErrorBanner } from './ProviderErrorBanner';

afterEach(() => cleanupReact());

function buttons(container: HTMLElement) {
  return [...container.querySelectorAll('button')].map((button) =>
    button.textContent?.trim(),
  );
}

describe('ProviderErrorBanner', () => {
  it('shows a titled banner with Retry and Copy', () => {
    const onRetry = vi.fn();
    const container = mountReact(
      <I18nProvider language="en">
        <ProviderErrorBanner
          content="[API Error: 429 Too many requests]"
          onRetry={onRetry}
        />
      </I18nProvider>,
    );
    const banner = container.querySelector('[role="alert"]')!;
    expect(banner.getAttribute('data-tenrouter-error-banner')).toBe(
      'rateLimit',
    );
    expect(banner.textContent).toContain('Rate limit reached');
    expect(banner.textContent).toContain('429 Too many requests');
    expect(buttons(container)).toEqual(['Retry', 'Copy details']);
    act(() => container.querySelector('button')!.click());
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('omits Retry when the error cannot be retried', () => {
    const container = mountReact(
      <I18nProvider language="ru">
        <ProviderErrorBanner content="401 Unauthorized" />
      </I18nProvider>,
    );
    expect(container.textContent).toContain('Ошибка авторизации');
    expect(buttons(container)).toEqual(['Скопировать']);
  });

  it('replaces the plain turn error text in SystemMessage', () => {
    const onRetryClick = vi.fn();
    const container = mountReact(
      <I18nProvider language="en">
        <SystemMessage
          content="fetch failed"
          variant="error"
          source="turn_error"
          showRetryHint
          onRetryClick={onRetryClick}
        />
      </I18nProvider>,
    );
    expect(
      container.querySelector('[data-tenrouter-error-banner="network"]'),
    ).not.toBeNull();
    act(() => container.querySelector('button')!.click());
    expect(onRetryClick).toHaveBeenCalledTimes(1);
  });

  it('keeps loop-detection errors in the plain layout', () => {
    const container = mountReact(
      <I18nProvider language="en">
        <SystemMessage
          content="Loop detected"
          variant="error"
          source="turn_error"
          data={{ errorKind: 'loop_detected' }}
        />
      </I18nProvider>,
    );
    expect(container.querySelector('[data-tenrouter-error-banner]')).toBeNull();
  });
});
