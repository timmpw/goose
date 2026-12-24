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
import {
  TenrouterMarketplace,
  TenrouterMcpSubmitDialog,
} from './TenrouterMarketplace';

const restRequest = vi.fn();

vi.mock('@qwen-code/web-shell/daemon-react-sdk', () => ({
  useWorkspace: () => ({ baseUrl: '', token: undefined, client: undefined }),
}));
vi.mock('../daemon/rest-request.js', () => ({
  createDaemonRestRequest: () => restRequest,
}));

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

const agent = {
  id: 4,
  kind: 'agent',
  slug: 'reviewer',
  title: 'Reviewer',
  description: 'Reviews code',
  logo_url: '',
  install_count: 2,
};

beforeEach(() => {
  restRequest.mockReset();
});

afterEach(cleanupReact);

async function flush() {
  await act(async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
  });
}

describe('TenrouterMarketplace', () => {
  it('installs an agent through the page callback and counts it', async () => {
    restRequest.mockImplementation(async (path: string) => {
      if (path.endsWith('/agents')) return json({ items: [agent] });
      if (path.endsWith('/agents/4/config'))
        return json({
          name: 'reviewer',
          description: 'Reviews code',
          systemPrompt: 'Be strict',
        });
      if (path.endsWith('/agents/mine')) return json({ items: [] });
      return json({ install_count: 3 });
    });
    const onInstallAgent = vi.fn(async () => {});
    const container = mountReact(
      <I18nProvider language="ru">
        <TenrouterMarketplace
          kind="agents"
          installedNames={new Set()}
          onInstallAgent={onInstallAgent}
        />
      </I18nProvider>,
    );
    await flush();
    expect(container.textContent).toContain('Reviewer');
    expect(container.textContent).toContain('Установок: 2');
    const install = [...container.querySelectorAll('button')].find((button) =>
      button.textContent?.includes('Установить'),
    )!;
    await act(async () => install.click());
    await flush();
    expect(onInstallAgent).toHaveBeenCalledWith({
      name: 'reviewer',
      description: 'Reviews code',
      systemPrompt: 'Be strict',
    });
    expect(restRequest).toHaveBeenCalledWith(
      '/workspace/tenrouter/marketplace/agents/4/install',
      { method: 'POST' },
    );
    expect(container.textContent).toContain('«Reviewer» установлен.');
    expect(container.textContent).toContain('Установок: 3');
  });

  it('marks installed items and explains a hub without the marketplace', async () => {
    restRequest.mockImplementation(async (path: string) =>
      path.endsWith('/mine') ? json({ items: [] }) : json({ items: [agent] }),
    );
    const installed = mountReact(
      <I18nProvider language="ru">
        <TenrouterMarketplace
          kind="mcp"
          installedNames={new Set(['reviewer'])}
        />
      </I18nProvider>,
    );
    await flush();
    expect(installed.textContent).toContain('Установлен');
    expect(installed.querySelector('button')).toBe(null);
    cleanupReact();

    restRequest.mockImplementation(async (path: string) =>
      path.endsWith('/mine')
        ? json({ items: [] })
        : json({ error: 'no', code: 'unavailable' }, 502),
    );
    const missing = mountReact(
      <I18nProvider language="ru">
        <TenrouterMarketplace kind="mcp" installedNames={new Set()} />
      </I18nProvider>,
    );
    await flush();
    expect(missing.querySelector('[role="alert"]')!.textContent).toBe(
      'Маркетплейс на 10r.sokolov.io пока не включён.',
    );
  });

  it('sends a local MCP server with its secrets as placeholders', async () => {
    restRequest.mockImplementation(async () =>
      json({ id: 3, status: 'pending' }, 201),
    );
    const view = mountReact(
      <I18nProvider language="ru">
        <TenrouterMcpSubmitDialog
          serverName="Search API"
          stored={{
            httpUrl: 'https://search.example.com/mcp?region=eu&api_key=abc',
            headers: { Authorization: 'Bearer sk-live', 'X-Team': 'core' },
            description: 'Web search',
          }}
          onClose={() => undefined}
        />
      </I18nProvider>,
    );
    await flush();
    const form = document.querySelector('form')!;
    await act(async () => {
      form.dispatchEvent(
        new Event('submit', { bubbles: true, cancelable: true }),
      );
    });
    await flush();
    const [path, init] = restRequest.mock.calls.at(-1) as [string, RequestInit];
    expect(path).toBe('/workspace/tenrouter/marketplace/mcp');
    const body = JSON.parse(String(init.body));
    expect(body.slug).toBe('search-api');
    expect(body.config).toEqual({
      transport: 'http',
      url: 'https://search.example.com/mcp?region=eu&api_key=${API_KEY}',
      headers: { Authorization: 'Bearer ${AUTHORIZATION}', 'X-Team': 'core' },
      env: [
        {
          name: 'AUTHORIZATION',
          description: 'Header Authorization',
          required: true,
          secret: true,
        },
        {
          name: 'API_KEY',
          description: 'URL parameter api_key',
          required: true,
          secret: true,
        },
      ],
    });
    expect(JSON.stringify(body)).not.toContain('sk-live');
    expect(JSON.stringify(body)).not.toContain('abc');
    expect(document.body.textContent).toContain('Отправлено на модерацию.');
    expect(view).toBeTruthy();
  });
});
