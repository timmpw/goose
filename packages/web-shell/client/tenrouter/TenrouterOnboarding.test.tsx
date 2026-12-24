// @vitest-environment jsdom
/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../i18n';
import { cleanupReact, mountReact } from '../test/reactHarness';
import { TENROUTER_HUB_URL, TenrouterOnboarding } from './TenrouterOnboarding';

vi.mock('../components/messages/AuthMessage', () => ({
  AuthMessage: () => <form data-testid="auth-form" />,
}));

afterEach(() => {
  cleanupReact();
  delete (window as { __TAURI__?: unknown }).__TAURI__;
});

function mount(language: 'en' | 'ru' = 'en') {
  return mountReact(
    <I18nProvider language={language}>
      <TenrouterOnboarding onMessage={() => {}} />
    </I18nProvider>,
  );
}

describe('TenrouterOnboarding', () => {
  it('links to the hub and embeds the key form', () => {
    const container = mount();
    const link = container.querySelector('a')!;
    expect(link.getAttribute('href')).toBe(TENROUTER_HUB_URL);
    expect(link.getAttribute('target')).toBe('_blank');
    expect(container.textContent).toContain('Create a key in the hub');
    expect(container.querySelector('[data-testid="auth-form"]')).not.toBe(null);
  });

  it('opens the hub through the desktop opener', async () => {
    const invoke = vi.fn().mockResolvedValue(undefined);
    (window as { __TAURI__?: unknown }).__TAURI__ = { core: { invoke } };
    const container = mount('ru');
    expect(container.textContent).toContain('Создайте ключ в хабе');
    await act(async () => {
      container.querySelector('a')!.click();
    });
    expect(invoke).toHaveBeenCalledWith('plugin:opener|open_url', {
      url: TENROUTER_HUB_URL,
    });
  });
});
