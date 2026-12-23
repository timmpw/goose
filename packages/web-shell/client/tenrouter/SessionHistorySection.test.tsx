// @vitest-environment jsdom
/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../i18n';
import { cleanupReact, flushReact, mountReact } from '../test/reactHarness';
import { SessionHistorySection } from './SessionHistorySection';

const deleteSession = vi.fn<(sessionId: string) => Promise<boolean>>();
const reload = vi.fn();
let sessionsState: {
  sessions: Array<Record<string, unknown>> | undefined;
  loading: boolean;
  error: Error | undefined;
};

vi.mock('../session-catalog/session-catalog-hooks', () => ({
  useWebShellSessions: () => ({ ...sessionsState, reload, deleteSession }),
}));

beforeEach(() => {
  sessionsState = {
    sessions: [
      {
        sessionId: 'a',
        workspaceCwd: '/w',
        displayName: 'Fix the login form',
        updatedAt: new Date().toISOString(),
      },
      {
        sessionId: 'b',
        workspaceCwd: '/w',
        displayName: 'Write release notes',
      },
      { sessionId: 'child', workspaceCwd: '/w', parentSessionId: 'a' },
    ],
    loading: false,
    error: undefined,
  };
  deleteSession.mockResolvedValue(true);
});

afterEach(() => {
  cleanupReact();
  vi.clearAllMocks();
});

function render(
  props: Partial<Parameters<typeof SessionHistorySection>[0]> = {},
) {
  const onOpenSession = vi.fn();
  const container = mountReact(
    <I18nProvider language="en">
      <SessionHistorySection onOpenSession={onOpenSession} {...props} />
    </I18nProvider>,
  );
  return { container, onOpenSession };
}

function rowTitles(container: HTMLElement) {
  return [...container.querySelectorAll('li')].map(
    (row) => row.querySelector('span')?.textContent,
  );
}

describe('SessionHistorySection', () => {
  it('lists top-level conversations and opens one on click', () => {
    const { container, onOpenSession } = render();
    expect(rowTitles(container)).toEqual([
      'Fix the login form',
      'Write release notes',
    ]);
    expect(container.textContent).toContain('2 conversations');
    act(() =>
      container
        .querySelector<HTMLButtonElement>(
          'button[aria-label="Open Write release notes"]',
        )!
        .click(),
    );
    expect(onOpenSession).toHaveBeenCalledWith('b', '/w');
  });

  it('filters by title', () => {
    const { container } = render();
    const input = container.querySelector('input')!;
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )!.set!;
      setter.call(input, 'release');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(rowTitles(container)).toEqual(['Write release notes']);
  });

  it('deletes after a confirming second click and leaves the current chat', async () => {
    const onCurrentSessionRemoved = vi.fn();
    const { container } = render({
      currentSessionId: 'a',
      onCurrentSessionRemoved,
    });
    const deleteButton = () =>
      container.querySelector<HTMLButtonElement>(
        'button[aria-label="Delete Fix the login form"]',
      )!;
    act(() => deleteButton().click());
    expect(deleteSession).not.toHaveBeenCalled();
    expect(deleteButton().textContent).toContain('Delete?');
    act(() => deleteButton().click());
    await flushReact();
    expect(deleteSession).toHaveBeenCalledWith('a');
    expect(onCurrentSessionRemoved).toHaveBeenCalledWith({
      sessionId: 'a',
      workspaceCwd: '/w',
    });
  });

  it('offers the session overview when the host can open it', () => {
    const onOpenOverview = vi.fn();
    const { container } = render({ onOpenOverview });
    const button = [...container.querySelectorAll('button')].find(
      (candidate) => candidate.textContent === 'Open session overview',
    )!;
    act(() => button.click());
    expect(onOpenOverview).toHaveBeenCalledTimes(1);
  });

  it('shows the empty and failed states', () => {
    sessionsState = { sessions: [], loading: false, error: undefined };
    const { container } = render();
    expect(container.textContent).toContain('No conversations yet.');
    cleanupReact();
    sessionsState = {
      sessions: undefined,
      loading: false,
      error: new Error('x'),
    };
    const failed = render().container;
    expect(failed.textContent).toContain('Could not load conversations.');
  });
});
