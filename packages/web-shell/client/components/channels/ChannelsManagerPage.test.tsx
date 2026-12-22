/**
 * @license
 * Copyright 2026 Qwen Team
 * SPDX-License-Identifier: Apache-2.0
 */

// @vitest-environment jsdom

import { act, type ComponentProps } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const {
  channelState,
  statusState,
  useChannelsMock,
  useConnectionMock,
  useStatusReportMock,
  workspaceState,
} = vi.hoisted(() => ({
  channelState: {
    current: {
      catalog: [] as Array<{
        type: string;
        displayName: string;
        manageable: boolean;
        outboundOnly?: boolean;
        fields: Array<{
          key: string;
          label: string;
          kind: 'string' | 'secret';
          required?: boolean;
        }>;
      }>,
      channels: {} as Record<
        string,
        {
          name: string;
          config: { type: string };
          secrets: Record<
            string,
            { present: boolean; source?: 'literal' | 'environment' }
          >;
          startsWithServe: boolean;
          runtime: {
            state: 'stopped' | 'starting' | 'connected' | 'partial' | 'error';
            lastError?: string;
          };
        }
      >,
      snapshot: {
        revision: '1',
        instances: {},
      } as
        | {
            revision: string;
            instances: Record<string, unknown>;
          }
        | undefined,
      loading: false,
      error: undefined as Error | undefined,
      reload: vi.fn(),
      createOrUpdate: vi.fn(),
      remove: vi.fn(),
      setStartup: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
      restart: vi.fn(),
      pairing: {
        list: vi.fn(),
        approve: vi.fn(),
        approvals: vi.fn(),
        revoke: vi.fn(),
      },
    },
  },
  useChannelsMock: vi.fn(),
  useConnectionMock: vi.fn(),
  useStatusReportMock: vi.fn(),
  statusState: {
    current: {
      report: undefined as
        | {
            security: {
              tokenConfigured: boolean;
              requireAuth: boolean;
              loopbackBind: boolean;
              oauthEnabled?: boolean;
            };
          }
        | undefined,
      loading: false,
      error: undefined as Error | undefined,
    },
  },
  workspaceState: {
    current: {
      workspaceCwd: '/workspace/demo',
      token: 'secret',
      capabilities: {
        features: ['channel_management'],
        workspaces: [] as Array<{
          id: string;
          cwd: string;
          displayName?: string;
          primary: boolean;
          trusted: boolean;
          kind?: 'live';
        }>,
      },
    },
  },
}));

vi.mock('@qwen-code/web-shell/daemon-react-sdk', () => ({
  useConnection: useConnectionMock,
  useChannels: (options: unknown) => {
    useChannelsMock(options);
    return channelState.current;
  },
  useStatusReport: (options: unknown) => {
    useStatusReportMock(options);
    return statusState.current;
  },
  useWorkspace: () => workspaceState.current,
}));

const { ChannelsManagerPage } = await import('./ChannelsManagerPage');
const { I18nProvider } = await import('../../i18n');

let container: HTMLDivElement;
let root: Root;

function channel(
  name: string,
  type: string,
  state: 'stopped' | 'starting' | 'connected' | 'partial' | 'error',
) {
  return {
    name,
    config: { type },
    secrets: {},
    startsWithServe: false,
    runtime: { state },
  };
}

async function renderPage(
  language: 'en' | 'zh-CN' = 'en',
  props: ComponentProps<typeof ChannelsManagerPage> = {},
) {
  await act(async () => {
    root.render(
      <I18nProvider language={language}>
        <ChannelsManagerPage onClose={vi.fn()} {...props} />
      </I18nProvider>,
    );
  });
}

function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    'value',
  )?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

function inputByLabel(label: string): HTMLInputElement | null {
  const match = Array.from(document.querySelectorAll('label')).find((item) =>
    item.textContent?.includes(label),
  );
  return match?.htmlFor
    ? document.querySelector<HTMLInputElement>(`#${match.htmlFor}`)
    : null;
}

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  channelState.current.catalog = [
    {
      type: 'gitlab',
      displayName: 'GitLab',
      manageable: true,
      fields: [
        {
          key: 'token',
          label: 'Token (descriptor)',
          kind: 'secret',
          required: true,
        },
        {
          key: 'baseUrl',
          label: 'Base URL (descriptor)',
          kind: 'string',
          required: true,
        },
      ],
    },
    {
      type: 'github',
      displayName: 'GitHub',
      manageable: true,
      fields: [],
    },
    {
      type: 'email',
      displayName: 'Email',
      manageable: true,
      fields: [],
    },
    {
      type: 'telegram',
      displayName: 'Telegram',
      manageable: true,
      fields: [],
    },
  ];
  channelState.current.channels = {
    gitlab: channel('GitLab Bot', 'gitlab', 'stopped'),
    hidden: channel('Telegram Bot', 'telegram', 'connected'),
  };
  channelState.current.snapshot = {
    revision: '1',
    instances: channelState.current.channels,
  };
  channelState.current.loading = false;
  channelState.current.error = undefined;
  useChannelsMock.mockReset();
  useConnectionMock.mockReset().mockReturnValue({});
  useStatusReportMock.mockReset();
  statusState.current = {
    report: undefined,
    loading: false,
    error: undefined,
  };
  channelState.current.reload.mockReset().mockResolvedValue(undefined);
  channelState.current.createOrUpdate.mockReset().mockResolvedValue(undefined);
  channelState.current.remove.mockReset().mockResolvedValue(undefined);
  channelState.current.setStartup.mockReset().mockResolvedValue(undefined);
  channelState.current.start.mockReset().mockResolvedValue(undefined);
  channelState.current.stop.mockReset().mockResolvedValue(undefined);
  channelState.current.restart.mockReset().mockResolvedValue(undefined);
  channelState.current.pairing.list
    .mockReset()
    .mockResolvedValue({ requests: [] });
  channelState.current.pairing.approve.mockReset();
  channelState.current.pairing.approvals
    .mockReset()
    .mockResolvedValue({ senderIds: [] });
  channelState.current.pairing.revoke.mockReset();
  workspaceState.current = {
    workspaceCwd: '/workspace/demo',
    token: 'secret',
    capabilities: { features: ['channel_management'], workspaces: [] },
  };
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('ChannelsManagerPage', () => {
  const webhookType = {
    type: 'generic-webhook',
    displayName: 'Generic Webhook',
    manageable: true,
    outboundOnly: true,
    fields: [
      {
        key: 'webhookUrl',
        label: 'Webhook URL',
        kind: 'secret' as const,
        required: true,
      },
    ],
  };

  it.each([
    {
      language: 'en' as const,
      name: 'Generic Webhook',
      title: 'Configure Generic Webhook',
      url: 'Webhook URL',
    },
    {
      language: 'zh-CN' as const,
      name: '通用 Webhook',
      title: '配置通用 Webhook',
      url: 'Webhook 地址',
    },
  ])(
    'opens a standalone generic endpoint editor in $language',
    async (copy) => {
      channelState.current.catalog.push(webhookType);
      channelState.current.channels = {
        receiver: channel('receiver', 'generic-webhook', 'connected'),
      };
      await renderPage(copy.language);
      const platform = container.querySelector<HTMLButtonElement>(
        '[data-testid="channel-platform-generic-webhook"]',
      )!;
      expect(platform.textContent).toContain(copy.name);
      expect(platform.querySelector('[aria-hidden="true"]')?.textContent).toBe(
        'WH',
      );
      expect(platform.getAttribute('aria-label')).toBe(copy.title);
      expect(
        container.querySelector('[data-slot="card"]')?.textContent,
      ).toContain(copy.name);
      await act(async () => platform.click());
      expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1);
      const dialog = document.querySelector('[role="dialog"]')!;
      expect(dialog.textContent).toContain(copy.title);
      expect(inputByLabel(copy.url)).not.toBeNull();
    },
  );

  it('offers only the platforms the host allows for setup', async () => {
    channelState.current.catalog.push(webhookType);
    await renderPage('en', {
      channelSetupTypes: ['generic-webhook', 'telegram', 'unknown'],
    });

    const platforms = container.querySelectorAll<HTMLButtonElement>(
      '[data-testid^="channel-platform-"]',
    );
    expect(platforms).toHaveLength(1);
    expect(platforms[0].getAttribute('aria-label')).toBe(
      'Configure Generic Webhook',
    );
    await act(async () => platforms[0].click());
    expect(inputByLabel('Webhook URL')).not.toBeNull();
    expect(inputByLabel('Personal Access Token')).toBeNull();
  });

  it('describes outbound readiness without claiming remote credential validation', async () => {
    channelState.current.catalog.push(webhookType);
    channelState.current.channels = {
      webhook: channel('webhook', 'generic-webhook', 'connected'),
    };
    await renderPage();
    expect(container.textContent).toContain('Ready to send');
    expect(container.textContent).toContain(
      'Remote credentials are checked when sending',
    );
  });

  it.each(['stopped', 'starting', 'partial', 'error'] as const)(
    'does not claim outbound readiness while %s',
    async (state) => {
      channelState.current.catalog.push(webhookType);
      channelState.current.channels = {
        webhook: channel('webhook', 'generic-webhook', state),
      };
      await renderPage();
      expect(container.textContent).toContain(
        'Not ready to send notifications.',
      );
      expect(container.textContent).not.toContain(
        'Sends notifications to the configured destination.',
      );
      expect(container.textContent).not.toContain('Ready to send');
    },
  );

  it('shows only the three enabled platforms and configured instances', async () => {
    await renderPage();

    expect(container.textContent).toContain('GitLab Bot');
    expect(container.textContent).toContain(
      'Offline and not receiving messages.',
    );
    expect(container.textContent).not.toContain('Telegram Bot');
    expect(
      container.querySelectorAll('[data-testid^="channel-platform-"]'),
    ).toHaveLength(3);
    expect(container.textContent).toContain('GitLab');
    expect(container.textContent).toContain('GitHub');
    expect(container.textContent).toContain('Email');
    expect(container.textContent).not.toContain('Telegram');
  });

  it.each(['en', 'zh-CN'] as const)(
    'names the supported platforms in the empty state in %s',
    async (language) => {
      channelState.current.channels = {};
      channelState.current.snapshot = { revision: '1', instances: {} };

      await renderPage(language);

      expect(container.textContent).toContain(
        language === 'zh-CN'
          ? '配置 GitHub、GitLab 或 Email'
          : 'Configure GitHub, GitLab, or Email',
      );
    },
  );

  it('lists a configured Email channel and offers its editor', async () => {
    channelState.current.channels = {
      ...channelState.current.channels,
      mail: channel('Agent Mailbox', 'email', 'connected'),
    };
    channelState.current.snapshot = {
      revision: '1',
      instances: channelState.current.channels,
    };

    await renderPage();

    // The instance list filtered on the same allowlist as the picker, so a
    // running Email channel was omitted from the page entirely and read as
    // "the configuration did not take effect".
    expect(container.textContent).toContain('Agent Mailbox');
    expect(container.textContent).toContain('Email');
    // Admitting Email must not admit the platforms still deliberately excluded.
    expect(container.textContent).not.toContain('Telegram Bot');
    expect(container.textContent).not.toContain('Telegram');

    const platform = container.querySelector<HTMLButtonElement>(
      '[data-testid="channel-platform-email"]',
    );
    expect(platform?.tagName).toBe('BUTTON');
    await act(async () => {
      platform?.click();
    });
    expect(document.body.textContent).toContain('Configure Email');
  });

  it('starts a stopped Channel from its card', async () => {
    await renderPage();

    const button = Array.from(container.querySelectorAll('button')).find(
      (item) => item.textContent?.trim() === 'Start',
    );
    expect(button).toBeDefined();
    await act(async () => {
      button?.click();
    });

    expect(channelState.current.start).toHaveBeenCalledWith('GitLab Bot');
  });

  it('updates whether a Channel starts with serve', async () => {
    await renderPage();

    const toggle =
      container.querySelector<HTMLButtonElement>('[role="switch"]');
    expect(toggle).not.toBeNull();
    await act(async () => {
      toggle?.click();
    });

    expect(channelState.current.setStartup).toHaveBeenCalledWith('GitLab Bot', {
      expectedRevision: '1',
      enabled: true,
    });
  });

  it('opens the typed editor from an available platform', async () => {
    await renderPage();

    const platform = container.querySelector<HTMLButtonElement>(
      '[data-testid="channel-platform-gitlab"]',
    );
    expect(platform?.tagName).toBe('BUTTON');
    await act(async () => {
      platform?.click();
    });

    expect(document.body.textContent).toContain('Configure GitLab');
    expect(document.body.textContent).toContain('Personal Access Token');
    expect(document.body.textContent).toContain('Instance URL');
  });

  it('manages the primary workspace by default and switches to a registered workspace', async () => {
    workspaceState.current = {
      ...workspaceState.current,
      workspaceCwd: '/workspace/secondary',
      capabilities: {
        features: ['channel_management'],
        workspaces: [
          {
            id: 'primary',
            cwd: '/workspace/main',
            displayName: 'Main repo',
            primary: true,
            trusted: true,
          },
          {
            id: 'secondary',
            cwd: '/workspace/secondary',
            displayName: 'Secondary repo',
            primary: false,
            trusted: true,
          },
        ],
      },
    };
    await renderPage();

    expect(useChannelsMock).toHaveBeenLastCalledWith({
      autoLoad: true,
      enabled: true,
      workspaceCwd: '/workspace/main',
    });

    const trigger = document.querySelector<HTMLElement>(
      '[aria-label="Workspace"]',
    );
    await act(async () => {
      trigger?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const secondary = Array.from(
      document.querySelectorAll<HTMLElement>('[role="option"]'),
    ).find((item) => item.textContent?.trim() === 'Secondary repo');
    await act(async () => {
      secondary?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(useChannelsMock).toHaveBeenLastCalledWith({
      autoLoad: true,
      enabled: true,
      workspaceCwd: '/workspace/secondary',
    });
  });

  it('attributes QR logins only on the workspace this tab session lives on', async () => {
    // The client id is registered with the session workspace's bridge, and the
    // daemon validates the header against the TARGET workspace's bridge. A
    // foreign id is a hard 400, so it must be withheld rather than sent.
    workspaceState.current = {
      ...workspaceState.current,
      capabilities: {
        features: ['channel_management'],
        workspaces: [
          {
            id: 'primary',
            cwd: '/workspace/main',
            displayName: 'Main repo',
            primary: true,
            trusted: true,
          },
          {
            id: 'secondary',
            cwd: '/workspace/secondary',
            displayName: 'Secondary repo',
            primary: false,
            trusted: true,
          },
        ],
      },
    };
    useConnectionMock.mockReturnValue({
      clientId: 'tab-a',
      sessionId: 'session-a',
      workspaceCwd: '/workspace/main',
    });
    await renderPage();

    expect(useChannelsMock).toHaveBeenLastCalledWith({
      autoLoad: true,
      enabled: true,
      workspaceCwd: '/workspace/main',
      clientId: 'tab-a',
    });

    const trigger = document.querySelector<HTMLElement>(
      '[aria-label="Workspace"]',
    );
    await act(async () => {
      trigger?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const secondary = Array.from(
      document.querySelectorAll<HTMLElement>('[role="option"]'),
    ).find((item) => item.textContent?.trim() === 'Secondary repo');
    await act(async () => {
      secondary?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(useChannelsMock).toHaveBeenLastCalledWith({
      autoLoad: true,
      enabled: true,
      workspaceCwd: '/workspace/secondary',
      clientId: undefined,
    });
  });

  it('withholds the QR client id when the session has ended in the selected workspace', async () => {
    useConnectionMock.mockReturnValue({
      clientId: 'tab-a',
      sessionId: undefined,
      workspaceCwd: '/workspace/demo',
    });
    await renderPage();

    expect(useChannelsMock).toHaveBeenLastCalledWith({
      autoLoad: true,
      enabled: true,
      workspaceCwd: '/workspace/demo',
      clientId: undefined,
    });
  });

  it('keeps a newer workspace selection when a dismissed save finishes', async () => {
    let finishSave!: () => void;
    channelState.current.createOrUpdate.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finishSave = resolve;
        }),
    );
    workspaceState.current = {
      ...workspaceState.current,
      capabilities: {
        features: ['channel_management'],
        workspaces: [
          {
            id: 'primary',
            cwd: '/workspace/main',
            displayName: 'Main repo',
            primary: true,
            trusted: true,
          },
          {
            id: 'secondary',
            cwd: '/workspace/secondary',
            displayName: 'Secondary repo',
            primary: false,
            trusted: true,
          },
          {
            id: 'third',
            cwd: '/workspace/third',
            displayName: 'Third repo',
            primary: false,
            trusted: true,
          },
        ],
      },
    };
    await renderPage();

    const platform = container.querySelector<HTMLButtonElement>(
      '[data-testid="channel-platform-gitlab"]',
    );
    await act(async () => platform?.click());
    const dialog = document.querySelector('[role="dialog"]');
    const workspaceLabel = Array.from(
      dialog?.querySelectorAll<HTMLLabelElement>('label') ?? [],
    ).find((label) => label.textContent?.includes('Workspace'));
    const workspaceTrigger = workspaceLabel?.htmlFor
      ? document.getElementById(workspaceLabel.htmlFor)
      : undefined;
    await act(async () => {
      workspaceTrigger?.dispatchEvent(
        new MouseEvent('click', { bubbles: true }),
      );
    });
    const secondary = Array.from(
      document.querySelectorAll<HTMLElement>('[role="option"]'),
    ).find((item) => item.textContent?.trim() === 'Secondary repo');
    await act(async () => secondary?.click());

    await act(async () => {
      setInputValue(inputByLabel('Instance name')!, 'release-bot');
      setInputValue(inputByLabel('Personal Access Token')!, 'glpat-token');
      setInputValue(
        inputByLabel('Instance URL')!,
        'https://gitlab.example.com',
      );
    });
    const save = Array.from(document.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === 'Save',
    );
    await act(async () => save?.click());
    expect(channelState.current.createOrUpdate).toHaveBeenCalledTimes(1);

    const cancel = Array.from(document.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === 'Cancel',
    );
    await act(async () => cancel?.click());
    const toolbarWorkspace = document.querySelector<HTMLElement>(
      '[aria-label="Workspace"]',
    );
    await act(async () => {
      toolbarWorkspace?.dispatchEvent(
        new MouseEvent('click', { bubbles: true }),
      );
    });
    const third = Array.from(
      document.querySelectorAll<HTMLElement>('[role="option"]'),
    ).find((item) => item.textContent?.trim() === 'Third repo');
    await act(async () => third?.click());
    expect(useChannelsMock).toHaveBeenLastCalledWith({
      autoLoad: true,
      enabled: true,
      workspaceCwd: '/workspace/third',
    });

    await act(async () => finishSave());
    expect(useChannelsMock).toHaveBeenLastCalledWith({
      autoLoad: true,
      enabled: true,
      workspaceCwd: '/workspace/third',
    });
  });

  it('keeps the full editor for existing connections when setup is hidden', async () => {
    channelState.current.channels.gitlab = {
      ...channelState.current.channels.gitlab,
      config: {
        type: 'gitlab',
        baseUrl: 'https://gitlab.example.com',
        groupPolicy: 'pairing',
      },
      secrets: {
        token: { present: true, source: 'literal' },
      },
    };
    channelState.current.pairing.list.mockResolvedValue({
      requests: [
        {
          senderId: 'user-42',
          senderName: 'Ada',
          code: 'ABCD1234',
          createdAt: Date.now(),
        },
      ],
    });
    await renderPage('en', { channelSetupTypes: [] });
    expect(container.querySelector('#channel-platforms')).toBeNull();

    const edit = Array.from(container.querySelectorAll('button')).find(
      (button) => button.getAttribute('aria-label') === 'Edit GitLab Bot',
    );
    await act(async () => {
      edit?.click();
    });

    expect(document.body.textContent).toContain('Edit GitLab');
    expect(inputByLabel('Instance URL')?.value).toBe(
      'https://gitlab.example.com',
    );
    const name = Array.from(document.querySelectorAll('input')).find(
      (input) => input.value === 'GitLab Bot',
    );
    expect(name?.disabled).toBe(true);
    expect(channelState.current.pairing.list).toHaveBeenCalledWith(
      'GitLab Bot',
    );
    expect(document.body.textContent).toContain('ABCD1234');
  });

  it('deletes a Channel with the current revision', async () => {
    await renderPage();

    const more = Array.from(container.querySelectorAll('button')).find(
      (button) =>
        button.getAttribute('aria-label') === 'More actions for GitLab Bot',
    );
    await act(async () => {
      more?.dispatchEvent(
        new MouseEvent('pointerdown', { bubbles: true, button: 0 }),
      );
    });
    const remove = Array.from(
      document.body.querySelectorAll<HTMLElement>('[role="menuitem"]'),
    ).find((item) => item.getAttribute('aria-label') === 'Delete GitLab Bot');
    await act(async () => {
      remove?.click();
    });
    expect(document.body.textContent).toContain('Delete GitLab Bot?');

    const dialog = document.querySelector('[role="alertdialog"]');
    const confirm = Array.from(dialog?.querySelectorAll('button') ?? []).find(
      (button) => button.textContent?.trim() === 'Delete',
    );
    await act(async () => {
      confirm?.click();
    });

    expect(channelState.current.remove).toHaveBeenCalledWith('GitLab Bot', {
      expectedRevision: '1',
    });
  });

  it('clears a stale lifecycle error after deleting the channel', async () => {
    channelState.current.start.mockRejectedValueOnce(
      new Error('stale start failure'),
    );
    await renderPage();

    const start = Array.from(container.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === 'Start',
    );
    await act(async () => start?.click());
    expect(container.textContent).toContain('stale start failure');

    const more = Array.from(container.querySelectorAll('button')).find(
      (button) =>
        button.getAttribute('aria-label') === 'More actions for GitLab Bot',
    );
    await act(async () => {
      more?.dispatchEvent(
        new MouseEvent('pointerdown', { bubbles: true, button: 0 }),
      );
    });
    const remove = Array.from(
      document.body.querySelectorAll<HTMLElement>('[role="menuitem"]'),
    ).find((item) => item.getAttribute('aria-label') === 'Delete GitLab Bot');
    await act(async () => remove?.click());
    const confirm = Array.from(
      document
        .querySelector('[role="alertdialog"]')
        ?.querySelectorAll('button') ?? [],
    ).find((button) => button.textContent?.trim() === 'Delete');
    await act(async () => confirm?.click());

    expect(container.textContent).not.toContain('stale start failure');
  });

  it('allows an independent lifecycle action after switching workspaces', async () => {
    let finishPrimaryStart!: () => void;
    let finishSecondaryStart!: () => void;
    channelState.current.start
      .mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            finishPrimaryStart = resolve;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            finishSecondaryStart = resolve;
          }),
      );
    workspaceState.current = {
      ...workspaceState.current,
      capabilities: {
        features: ['channel_management'],
        workspaces: [
          {
            id: 'primary',
            cwd: '/workspace/main',
            displayName: 'Main repo',
            primary: true,
            trusted: true,
          },
          {
            id: 'secondary',
            cwd: '/workspace/secondary',
            displayName: 'Secondary repo',
            primary: false,
            trusted: true,
          },
        ],
      },
    };
    await renderPage();

    const start = Array.from(container.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === 'Start',
    );
    await act(async () => start?.click());
    const workspaceTrigger = container.querySelector<HTMLButtonElement>(
      '[aria-label="Workspace"]',
    );
    expect(workspaceTrigger?.disabled).toBe(false);
    await act(async () => {
      workspaceTrigger?.dispatchEvent(
        new MouseEvent('click', { bubbles: true }),
      );
    });
    const secondary = Array.from(
      document.querySelectorAll<HTMLElement>('[role="option"]'),
    ).find((item) => item.textContent?.trim() === 'Secondary repo');
    await act(async () => {
      secondary?.click();
    });

    expect(useChannelsMock).toHaveBeenLastCalledWith({
      autoLoad: true,
      enabled: true,
      workspaceCwd: '/workspace/secondary',
    });
    const secondaryStart = Array.from(
      container.querySelectorAll('button'),
    ).find((button) => button.textContent?.trim() === 'Start');
    expect(secondaryStart?.disabled).toBe(false);
    await act(async () => secondaryStart?.click());
    expect(channelState.current.start).toHaveBeenCalledTimes(2);
    expect(secondaryStart?.disabled).toBe(true);

    await act(async () => {
      workspaceTrigger?.dispatchEvent(
        new MouseEvent('click', { bubbles: true }),
      );
    });
    const primary = Array.from(
      document.querySelectorAll<HTMLElement>('[role="option"]'),
    ).find((item) => item.textContent?.includes('Main repo'));
    expect(primary).toBeDefined();
    await act(async () => primary?.click());
    expect(useChannelsMock).toHaveBeenLastCalledWith({
      autoLoad: true,
      enabled: true,
      workspaceCwd: '/workspace/main',
    });
    const primaryStart = Array.from(container.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === 'Start',
    );
    expect(primaryStart?.disabled).toBe(true);
    expect(primaryStart?.querySelector('[data-slot="spinner"]')).not.toBeNull();

    await act(async () => {
      workspaceTrigger?.dispatchEvent(
        new MouseEvent('click', { bubbles: true }),
      );
    });
    const secondaryAgain = Array.from(
      document.querySelectorAll<HTMLElement>('[role="option"]'),
    ).find((item) => item.textContent?.trim() === 'Secondary repo');
    await act(async () => secondaryAgain?.click());

    await act(async () => finishPrimaryStart());
    expect(secondaryStart?.disabled).toBe(true);

    await act(async () => finishSecondaryStart());
    expect(secondaryStart?.disabled).toBe(false);
  });

  it('keeps restart in the overflow menu for a running Channel', async () => {
    channelState.current.channels.gitlab = channel(
      'GitLab Bot',
      'gitlab',
      'connected',
    );
    channelState.current.snapshot = {
      revision: '1',
      instances: channelState.current.channels,
    };
    await renderPage();

    const more = Array.from(container.querySelectorAll('button')).find(
      (button) =>
        button.getAttribute('aria-label') === 'More actions for GitLab Bot',
    );
    await act(async () => {
      more?.dispatchEvent(
        new MouseEvent('pointerdown', { bubbles: true, button: 0 }),
      );
    });
    const restart = Array.from(
      document.body.querySelectorAll<HTMLElement>('[role="menuitem"]'),
    ).find((item) => item.textContent?.trim() === 'Restart');
    await act(async () => {
      restart?.click();
    });

    expect(channelState.current.restart).toHaveBeenCalledWith('GitLab Bot');
  });

  it('closes an editor when the selected workspace changes', async () => {
    await renderPage();
    const platform = container.querySelector<HTMLButtonElement>(
      '[data-testid="channel-platform-gitlab"]',
    );
    await act(async () => {
      platform?.click();
    });
    expect(document.body.textContent).toContain('Configure GitLab');

    workspaceState.current = {
      ...workspaceState.current,
      workspaceCwd: '/workspace/other',
    };
    channelState.current.snapshot = {
      revision: 'other-1',
      instances: {},
    };
    channelState.current.channels = {};
    await renderPage();

    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it('allows lifecycle controls without a bearer token on trusted loopback', async () => {
    workspaceState.current = {
      ...workspaceState.current,
      token: '',
    };
    statusState.current.report = {
      security: {
        tokenConfigured: false,
        requireAuth: false,
        loopbackBind: true,
      },
    };
    await renderPage();

    expect(container.textContent).not.toContain(
      'Channel management is read-only',
    );
    const start = Array.from(container.querySelectorAll('button')).find(
      (item) => item.textContent?.trim() === 'Start',
    );
    expect(start?.disabled).toBe(false);
    await act(async () => {
      start?.click();
    });
    expect(channelState.current.start).toHaveBeenCalledWith('GitLab Bot');
  });

  it('allows lifecycle controls for an OAuth-authenticated remote browser without a bearer token', async () => {
    workspaceState.current = {
      ...workspaceState.current,
      token: '',
    };
    statusState.current.report = {
      security: {
        tokenConfigured: false,
        requireAuth: false,
        loopbackBind: false,
        oauthEnabled: true,
      },
    };
    await renderPage();

    expect(container.textContent).not.toContain(
      'Channel management is read-only',
    );
    const start = Array.from(container.querySelectorAll('button')).find(
      (item) => item.textContent?.trim() === 'Start',
    );
    expect(start?.disabled).toBe(false);
  });

  it('disables lifecycle controls without operator authority', async () => {
    workspaceState.current = {
      ...workspaceState.current,
      token: '',
    };
    statusState.current.report = {
      security: {
        tokenConfigured: false,
        requireAuth: false,
        loopbackBind: false,
      },
    };
    await renderPage();

    expect(container.textContent).toContain('Channel management is read-only');
    const start = Array.from(container.querySelectorAll('button')).find(
      (item) => item.textContent?.trim() === 'Start',
    );
    expect(start?.disabled).toBe(true);
  });

  it.each([
    [
      'a configured daemon token',
      { tokenConfigured: true, requireAuth: false, loopbackBind: true },
    ],
    [
      'require-auth',
      { tokenConfigured: false, requireAuth: true, loopbackBind: true },
    ],
    ['an unavailable status report', undefined],
  ])('fails closed without a bearer under %s', async (_label, security) => {
    workspaceState.current = {
      ...workspaceState.current,
      token: '',
    };
    statusState.current.report = security ? { security } : undefined;
    statusState.current.error = security
      ? undefined
      : new Error('status unavailable');
    await renderPage();

    expect(container.textContent).toContain('Channel management is read-only');
    const start = Array.from(container.querySelectorAll('button')).find(
      (item) => item.textContent?.trim() === 'Start',
    );
    expect(start?.disabled).toBe(true);
  });

  it('does not load Channel routes when the capability is unavailable', async () => {
    workspaceState.current = {
      ...workspaceState.current,
      capabilities: { features: [], workspaces: [] },
    };
    await renderPage();

    expect(container.textContent).toContain(
      'Channel management is not supported',
    );
    expect(useChannelsMock).toHaveBeenLastCalledWith({
      autoLoad: false,
      enabled: false,
      workspaceCwd: '/workspace/demo',
    });
    expect(
      document.querySelector<HTMLButtonElement>('[aria-label="Workspace"]')
        ?.disabled,
    ).toBe(true);
  });

  it('selects initialWorkspaceCwd and switches when navigationRequest advances', async () => {
    workspaceState.current = {
      ...workspaceState.current,
      capabilities: {
        features: ['channel_management'],
        workspaces: [
          {
            id: 'primary',
            cwd: '/workspace/demo',
            primary: true,
            trusted: true,
          },
          {
            id: 'secondary',
            cwd: '/workspace/other',
            primary: false,
            trusted: true,
          },
        ],
      },
    };
    await act(async () => {
      root.render(
        <I18nProvider language="en">
          <ChannelsManagerPage
            onClose={vi.fn()}
            initialWorkspaceCwd="/workspace/other"
            navigationRequest={1}
          />
        </I18nProvider>,
      );
    });
    expect(useChannelsMock).toHaveBeenLastCalledWith({
      autoLoad: true,
      enabled: true,
      workspaceCwd: '/workspace/other',
    });

    await act(async () => {
      root.render(
        <I18nProvider language="en">
          <ChannelsManagerPage
            onClose={vi.fn()}
            initialWorkspaceCwd="/workspace/demo"
            navigationRequest={2}
          />
        </I18nProvider>,
      );
    });
    expect(useChannelsMock).toHaveBeenLastCalledWith({
      autoLoad: true,
      enabled: true,
      workspaceCwd: '/workspace/demo',
    });
  });

  it('omits the standalone header when embedded and exposes Logs on channel cards even in read-only mode', async () => {
    workspaceState.current.token = undefined;
    statusState.current.report = {
      security: {
        oauthEnabled: false,
        loopbackBind: true,
        tokenConfigured: true,
        requireAuth: true,
      },
    };
    const bot = {
      name: 'gh-bot',
      config: { type: 'github' },
      secrets: {},
      startsWithServe: true,
      runtime: { state: 'connected' as const },
    };
    channelState.current.snapshot = {
      revision: '1',
      instances: { 'gh-bot': bot },
    };
    channelState.current.channels = { 'gh-bot': bot };

    const onInspectLogs = vi.fn();
    await renderPage('en', {
      embedded: true,
      workspaceCwd: '/workspace/demo',
      onInspectLogs,
    });

    expect(container.querySelector('h1')).toBeNull();
    const logsButton = container.querySelector<HTMLButtonElement>(
      'button[aria-label="View activity logs for gh-bot"]',
    );
    expect(logsButton).not.toBeNull();
    expect(logsButton?.disabled).toBe(false);

    await act(async () => {
      logsButton!.click();
    });
    expect(onInspectLogs).toHaveBeenCalledWith('gh-bot', '/workspace/demo');
  });
});
