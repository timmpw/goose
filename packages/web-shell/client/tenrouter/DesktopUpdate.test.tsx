// @vitest-environment jsdom
/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../i18n';
import { cleanupReact, mountReact } from '../test/reactHarness';
import { DesktopUpdateBanner, DesktopUpdateSection } from './DesktopUpdate';
import type { DesktopUpdateSnapshot } from './updateStatus';

type Handler = (event: { payload: unknown }) => void;

let snapshot: DesktopUpdateSnapshot;
let statusHandler: Handler | undefined;
const invoke = vi.fn();

beforeEach(() => {
  snapshot = { currentVersion: '0.1.3', status: { state: 'idle' } };
  statusHandler = undefined;
  invoke.mockReset();
  invoke.mockImplementation(async (command: string) => {
    if (command === 'update_state' || command === 'check_updates_now') {
      return snapshot;
    }
    return undefined;
  });
  (window as { __TAURI__?: unknown }).__TAURI__ = {
    core: { invoke },
    event: {
      listen: async (_event: string, handler: Handler) => {
        statusHandler = handler;
        return () => undefined;
      },
    },
  };
});

afterEach(() => {
  cleanupReact();
  delete (window as { __TAURI__?: unknown }).__TAURI__;
});

async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe('DesktopUpdateBanner', () => {
  it('appears once an update is downloaded and restarts on click', async () => {
    const container = mountReact(
      <I18nProvider language="en">
        <DesktopUpdateBanner />
      </I18nProvider>,
    );
    await flush();
    expect(container.querySelector('[data-tenrouter-update-banner]')).toBe(
      null,
    );

    await act(async () => {
      statusHandler?.({
        payload: {
          currentVersion: '0.1.3',
          status: { state: 'ready', version: '0.1.4' },
        },
      });
    });
    const banner = container.querySelector('[data-tenrouter-update-banner]')!;
    expect(banner.textContent).toContain('10Router 0.1.4 is ready to install');

    const restart = [...banner.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'Restart and update',
    )!;
    await act(async () => {
      restart.click();
    });
    expect(invoke).toHaveBeenCalledWith('install_update');
  });

  it('hides for the dismissed version', async () => {
    snapshot = {
      currentVersion: '0.1.3',
      status: { state: 'ready', version: '0.1.4' },
    };
    const container = mountReact(
      <I18nProvider language="en">
        <DesktopUpdateBanner />
      </I18nProvider>,
    );
    await flush();
    const later = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Later"]',
    )!;
    await act(async () => {
      later.click();
    });
    expect(container.querySelector('[data-tenrouter-update-banner]')).toBe(
      null,
    );
  });
});

describe('DesktopUpdateSection', () => {
  it('shows the version and checks on demand', async () => {
    const container = mountReact(
      <I18nProvider language="en">
        <DesktopUpdateSection />
      </I18nProvider>,
    );
    await flush();
    expect(container.textContent).toContain('Version 0.1.3');
    snapshot = { currentVersion: '0.1.3', status: { state: 'upToDate' } };
    const check = [...container.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'Check for updates',
    )!;
    await act(async () => {
      check.click();
    });
    await flush();
    expect(invoke).toHaveBeenCalledWith('check_updates_now');
    expect(
      container.querySelector('[data-tenrouter-update-status]')?.textContent,
    ).toBe('10Router is up to date.');
  });

  it('renders nothing outside the desktop shell', async () => {
    delete (window as { __TAURI__?: unknown }).__TAURI__;
    const container = mountReact(
      <I18nProvider language="en">
        <DesktopUpdateSection />
      </I18nProvider>,
    );
    await flush();
    expect(container.textContent).toBe('');
  });
});
