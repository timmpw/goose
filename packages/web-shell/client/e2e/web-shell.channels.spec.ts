/**
 * @license
 * Copyright 2026 Qwen Team
 * SPDX-License-Identifier: Apache-2.0
 */

import { expect, test, type Page, type TestInfo } from './utils/test';
import {
  createWebShellDaemonScenario,
  installMockDaemon,
  replayCompleteEvent,
} from './utils/mockDaemon';

test('shows channel sessions in the sidebar channel catalog', async ({
  page,
}, testInfo) => {
  const workspaceCwd = '/tmp/qwen-web-shell-e2e';
  // DaemonSessionSummary requires workspaceCwd; keep a shared base so every
  // fixture matches the shape the real daemon returns.
  const baseSession = { workspaceCwd };
  const scenario = createWebShellDaemonScenario({
    workspaceCwd,
    capabilities: {
      features: [
        'session_events',
        'permission_vote',
        'session_permission_vote',
        'session_scope_override',
        'session_source_metadata',
        'channel_management',
      ],
    },
    channelTypes: [
      {
        type: 'github',
        displayName: 'GitHub',
        manageable: true,
        fields: [],
      },
      {
        type: 'gitlab',
        displayName: 'GitLab',
        manageable: true,
        fields: [],
      },
    ],
    channels: {
      revision: '1',
      instances: {
        'release-bot': {
          name: 'release-bot',
          config: { type: 'github' },
          secrets: {},
          startsWithServe: false,
          runtime: { state: 'connected' },
        },
        'ops-bot': {
          name: 'ops-bot',
          config: { type: 'github' },
          secrets: {},
          startsWithServe: false,
          runtime: { state: 'connected' },
        },
        'gitlab-main': {
          name: 'gitlab-main',
          config: { type: 'gitlab' },
          secrets: {},
          startsWithServe: false,
          runtime: { state: 'connected' },
        },
      },
    },
    sessions: [
      {
        ...baseSession,
        sessionId: 'task-session',
        displayName: 'Web Shell task',
        sourceType: 'default',
      },
      {
        ...baseSession,
        sessionId: 'github-session',
        displayName: 'GitHub conversation',
        sourceType: 'channel',
        sourceId: 'release-bot',
      },
      {
        ...baseSession,
        sessionId: 'github-ops-session',
        displayName: 'GitHub ops conversation',
        sourceType: 'channel',
        sourceId: 'ops-bot',
        isPinned: true,
      },
      {
        ...baseSession,
        sessionId: 'gitlab-session',
        displayName: 'GitLab conversation',
        sourceType: 'channel',
        sourceId: 'gitlab-main',
      },
      {
        ...baseSession,
        sessionId: 'legacy-channel-session',
        displayName: 'Legacy channel conversation',
        sourceType: 'channel',
      },
    ],
  });
  const daemon = await installMockDaemon(page, scenario, {
    baseURL: String(testInfo.project.use.baseURL),
  });

  await page.goto(`/session/${encodeURIComponent(scenario.sessionId)}`);
  await expect(
    page.locator('[data-web-shell-root]:not([data-web-shell-gate])'),
  ).toBeVisible();
  const connection = await daemon.sse.waitForConnection(scenario.sessionId);
  await daemon.sendEvent(
    replayCompleteEvent({ sessionId: connection.sessionId }),
  );
  await expect(page.getByText('Loading...')).toHaveCount(0);

  await expect(page.getByText('Web Shell task', { exact: true })).toBeVisible();
  await expect(page.getByText('GitHub conversation')).toHaveCount(0);
  await expect(page.getByText('Legacy channel conversation')).toHaveCount(0);
  await page.getByRole('button', { name: 'Channels', exact: true }).click();
  await expect(
    page.getByText('GitHub conversation', { exact: true }),
  ).toBeVisible();
  await expect(page.getByText('Web Shell task')).toHaveCount(0);
  await expect(page.getByTestId('inline-panel')).toBeVisible();
  const sidebar = page.locator('[data-web-shell-sidebar-section="channels"]');
  await expect(sidebar.getByTestId('manage-workspaces')).toHaveCount(0);
  await expect(
    sidebar.getByRole('button', { name: 'Add workspace', exact: true }),
  ).toHaveCount(0);
  await expect(sidebar.locator('[aria-label="Workspace actions"]')).toHaveCount(
    0,
  );

  const githubGroup = page.getByRole('region', { name: 'GitHub' });
  await expect(githubGroup).toContainText('GitHub conversation');
  await expect(githubGroup).toContainText('GitHub ops conversation');
  await expect(githubGroup).not.toContainText('GitLab conversation');
  await expect(page.getByRole('region', { name: 'GitLab' })).toContainText(
    'GitLab conversation',
  );
  await expect(
    page.getByRole('region', { name: 'Other channels' }),
  ).toContainText('Legacy channel conversation');

  const githubToggle = githubGroup.getByRole('button').first();
  await expect(githubToggle).toHaveAttribute('aria-expanded', 'true');
  await githubToggle.click();
  await expect(githubToggle).toHaveAttribute('aria-expanded', 'false');
  await expect(
    page.getByText('GitHub conversation', { exact: true }),
  ).toHaveCount(0);
  await githubToggle.click();
  await expect(githubToggle).toHaveAttribute('aria-expanded', 'true');

  scenario.sessions.push({
    ...baseSession,
    sessionId: 'new-github-session',
    displayName: 'New GitHub conversation',
    sourceType: 'channel',
    sourceId: 'release-bot',
  });
  await expect(
    page.getByText('New GitHub conversation', { exact: true }),
  ).toBeVisible({ timeout: 5_000 });
  await expect(githubGroup).toContainText('New GitHub conversation');

  const column = page.locator('[data-web-shell-sidebar-section="channels"]');
  const channelNav = page
    .locator('[data-web-shell-navigation-rail]')
    .getByRole('button', { name: 'Channels', exact: true });
  await expect(column).toBeVisible();
  await expect(column).toHaveCSS('width', '300px');
  await expect(page.getByRole('tab', { name: 'Channels' })).toHaveCount(0);
  await expect(column.getByRole('button', { name: 'Settings' })).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'Channels', exact: true }),
  ).toBeVisible();
  await channelNav.click();
  await expect(page.getByTestId('inline-panel')).toBeVisible();
  await expect(column).toBeVisible();
  await expect(channelNav).toHaveAttribute('aria-current', 'page');
  await column.getByText('GitHub conversation', { exact: true }).click();
  const channelConnection =
    await daemon.sse.waitForConnection('github-session');
  await daemon.sendEvent(
    replayCompleteEvent({ sessionId: channelConnection.sessionId }),
  );
  await expect(page.getByTestId('inline-panel')).toHaveCount(0);
  await expect(channelNav).toHaveAttribute('aria-current', 'page');
  await expect(column).toBeVisible();
  await page.keyboard.press('Control+b');
  await expect(column).toBeHidden();
  await channelNav.click();
  await expect(column).toBeVisible();
  await expect(page.getByTestId('inline-panel')).toBeVisible();
  await page.getByRole('button', { name: 'Home', exact: true }).click();
  await expect(page.getByText('Web Shell task', { exact: true })).toBeVisible();
  await expect(page.getByTestId('manage-workspaces')).toBeAttached();
  await expect(page.locator('[aria-label="Workspace actions"]')).toBeAttached();
  await expect(
    page.getByText('GitHub conversation', { exact: true }),
  ).toHaveCount(0);
});

test('shows Qwen Live sessions in Tasks and excludes them from Channels @smoke', async ({
  page,
}, testInfo) => {
  const workspaceCwd = '/tmp/qwen-web-shell-e2e';
  const scenario = createWebShellDaemonScenario({
    workspaceCwd,
    sessions: [
      {
        workspaceCwd,
        sessionId: 'qwen-live-task',
        clientCount: 1,
        hasActivePrompt: false,
        displayName: 'Qwen Live task fixture',
        sourceType: 'qwen-live',
      },
      {
        workspaceCwd,
        sessionId: 'ordinary-task',
        displayName: 'Ordinary task fixture',
        sourceType: 'default',
      },
      {
        workspaceCwd,
        sessionId: 'channel-task',
        displayName: 'Channel task fixture',
        sourceType: 'channel',
      },
    ],
  });
  scenario.capabilities.features.push(
    'session_archive',
    'workspace_session_metadata',
  );
  await installMockDaemon(page, scenario, {
    baseURL: String(testInfo.project.use.baseURL),
  });

  await page.goto('/');
  await expect(
    page.getByRole('button', { name: 'Home', exact: true }),
  ).toHaveAttribute('aria-current', 'page');
  await expect(
    page.getByText('Qwen Live task fixture', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('Channel task fixture', { exact: true }),
  ).toHaveCount(0);

  const liveRow = page
    .locator('[data-web-shell-session-title]', {
      hasText: 'Qwen Live task fixture',
    })
    .locator('..');
  await liveRow.hover();
  await expect(
    liveRow.getByRole('button', { name: 'Delete', exact: true }),
  ).toHaveCount(0);
  await liveRow.getByRole('button', { name: 'More actions' }).click();
  await expect(
    page.getByRole('menuitem', { name: 'Delete', exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('menuitem', { name: 'Archive', exact: true }),
  ).toHaveCount(0);
  await page.keyboard.press('Escape');

  const ordinaryRow = page
    .locator('[data-web-shell-session-title]', {
      hasText: 'Ordinary task fixture',
    })
    .locator('..');
  await ordinaryRow.hover();
  await ordinaryRow.getByRole('button', { name: 'More actions' }).click();
  await expect(
    page.getByRole('menuitem', { name: 'Delete', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('menuitem', { name: 'Archive', exact: true }),
  ).toBeVisible();
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Channels', exact: true }).click();
  await expect(
    page.getByText('Channel task fixture', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('Qwen Live task fixture', { exact: true }),
  ).toHaveCount(0);

  await page.getByRole('button', { name: 'Home', exact: true }).click();
  await expect(
    page.getByText('Qwen Live task fixture', { exact: true }),
  ).toBeVisible();
});

test('edits GitHub bound-session action templates on demand and toggles fullscreen @smoke', async ({
  page,
}, testInfo) => {
  const workspaceCwd = '/tmp/qwen-web-shell-e2e';
  const scenario = createWebShellDaemonScenario({
    workspaceCwd,
    capabilities: {
      features: [
        'session_events',
        'permission_vote',
        'session_permission_vote',
        'session_scope_override',
        'session_source_metadata',
        'channel_management',
      ],
    },
    channelTypes: [
      {
        type: 'github',
        displayName: 'GitHub',
        manageable: true,
        fields: [
          {
            key: 'useLocalGh',
            label: 'Use Local GitHub CLI Authentication',
            kind: 'boolean',
          },
          {
            key: 'groupPolicy',
            label: 'Group Policy',
            kind: 'enum',
            required: true,
            default: 'open',
            options: [
              { value: 'open', label: 'Open' },
              { value: 'allowlist', label: 'Allowlist' },
              { value: 'pairing', label: 'Pairing' },
              { value: 'disabled', label: 'Disabled' },
            ],
          },
          {
            key: 'deliverToBoundSessions',
            label: 'Deliver To PR-Bound Sessions',
            kind: 'boolean',
            default: 'false',
          },
          {
            key: 'boundSessionActions',
            label: 'Bound Session Actions',
            kind: 'record',
            options: [
              {
                value: 'default',
                label: 'default',
                description: 'Fallback for any unmatched event',
                group: 'any',
              },
              {
                value: 'watch:ci_failure',
                label: 'watch:ci_failure',
                description: 'CI checks turn red on a head commit',
                group: 'any',
              },
              {
                value: 'comment',
                label: 'comment',
                description: 'A new comment notification',
                group: 'any',
              },
              {
                value: 'review:watch:ci_failure',
                label: 'review:watch:ci_failure',
                description: 'CI checks turn red on a head commit',
                group: 'review',
              },
              {
                value: 'fix:comment',
                label: 'fix:comment',
                description: 'A new comment notification',
                group: 'fix',
              },
            ],
          },
        ],
      },
    ],
  });
  await page.addInitScript(() => {
    window.sessionStorage.setItem('qwen-daemon-token', 'e2e-token');
  });
  const daemon = await installMockDaemon(page, scenario, {
    baseURL: String(testInfo.project.use.baseURL),
  });

  await page.goto(`/session/${encodeURIComponent(scenario.sessionId)}`);
  await expect(
    page.locator('[data-web-shell-root]:not([data-web-shell-gate])'),
  ).toBeVisible();
  const connection = await daemon.sse.waitForConnection(scenario.sessionId);
  await daemon.sendEvent(
    replayCompleteEvent({ sessionId: connection.sessionId }),
  );
  await expect(page.getByText('Loading...')).toHaveCount(0);

  await page.getByRole('button', { name: 'Channels', exact: true }).click();
  await page.getByRole('button', { name: 'Configure GitHub' }).click();
  const editor = page.getByRole('dialog');
  await expect(
    editor.getByRole('heading', { name: 'Configure GitHub' }),
  ).toBeVisible();

  // On-demand rows: a fresh draft shows the add picker, not one input per
  // descriptor option.
  const addPicker = editor.getByLabel('Bound Session Actions');
  await expect(addPicker).toBeVisible();
  await expect(editor.locator('textarea')).toHaveCount(0);

  // Fullscreen toggle enlarges the dialog and back. Locate by aria-pressed:
  // the accessible name flips between Fullscreen and Exit fullscreen.
  const fullscreenButton = editor.locator('button[aria-pressed]');
  await expect(fullscreenButton).toHaveAttribute('aria-label', 'Fullscreen');
  const viewport = { width: 1366, height: 500 };
  await page.setViewportSize(viewport);
  await fullscreenButton.click();
  await expect(fullscreenButton).toHaveAttribute('aria-pressed', 'true');
  // The dialog size transitions over 100ms; poll the settled width.
  await expect
    .poll(async () => (await editor.boundingBox())?.width ?? 0)
    .toBeGreaterThan(viewport.width - 64);
  await expect
    .poll(() => editor.evaluate((el) => el.scrollHeight - el.clientHeight))
    .toBe(0);
  await expect(editor.getByRole('button', { name: 'Save' })).toBeInViewport({
    ratio: 1,
  });
  await fullscreenButton.click();
  await expect(fullscreenButton).toHaveAttribute('aria-pressed', 'false');

  await editor.getByLabel('Instance name').fill('gh-bot');
  await editor
    .getByRole('switch', { name: 'Use Local GitHub CLI Authentication' })
    .click();
  await editor
    .getByRole('switch', { name: 'Deliver To PR-Bound Sessions' })
    .click();

  // Add two keys; leave one empty — the save must filter it out.
  await addPicker.click();
  await page.getByRole('option', { name: /review:watch:ci_failure/ }).click();
  const template = 'Review CI failure on %repo%#%pr%\nRun /verify-pr';
  await editor
    .getByRole('textbox', { name: 'review:watch:ci_failure' })
    .fill(template);
  await addPicker.click();
  await page.getByRole('option', { name: /fix:comment/ }).click();
  await editor.getByRole('button', { name: 'Save' }).click();
  await expect(
    editor.getByRole('heading', { name: 'Configure GitHub' }),
  ).toHaveCount(0);

  const upserts = () =>
    daemon.requests.filter(
      (request) =>
        request.method === 'PUT' && request.path.endsWith('/channels/gh-bot'),
    );
  await expect.poll(() => upserts().length).toBe(1);
  expect(upserts()[0]?.body).toEqual(
    expect.objectContaining({
      config: expect.objectContaining({
        type: 'github',
        useLocalGh: true,
        deliverToBoundSessions: true,
        boundSessionActions: { 'review:watch:ci_failure': template },
      }),
    }),
  );

  // Reopen: the stored row round-trips; deleting it drops the key on save.
  await page.getByRole('button', { name: 'Edit gh-bot' }).click();
  await expect(
    editor.getByRole('textbox', { name: 'review:watch:ci_failure' }),
  ).toHaveValue(template);
  await editor
    .getByRole('button', { name: 'Remove review:watch:ci_failure' })
    .click();
  await expect(editor.locator('textarea')).toHaveCount(0);
  await editor.getByRole('button', { name: 'Save' }).click();
  await expect.poll(() => upserts().length).toBe(2);
  const secondBody = upserts()[1]?.body as {
    config: Record<string, unknown>;
  };
  expect(secondBody.config['boundSessionActions']).toBeUndefined();
});

test('lists a configured Email channel and hides its inert group controls @smoke', async ({
  page,
}, testInfo) => {
  const scenario = createWebShellDaemonScenario({
    capabilities: {
      features: [
        'session_events',
        'permission_vote',
        'session_permission_vote',
        'session_scope_override',
        'session_source_metadata',
        'channel_management',
      ],
      workspaces: [
        {
          id: 'primary',
          cwd: '/tmp/qwen-web-shell-e2e',
          displayName: 'Main workspace',
          primary: true,
          trusted: true,
        },
      ],
    },
    channelTypes: [
      {
        type: 'email',
        displayName: 'Email',
        manageable: true,
        fields: [
          {
            key: 'address',
            label: 'address',
            kind: 'string',
            required: true,
            envResolvable: true,
          },
          {
            key: 'imapHost',
            label: 'imapHost',
            kind: 'string',
            required: true,
            envResolvable: true,
          },
          {
            key: 'imapPassword',
            label: 'imapPassword',
            kind: 'secret',
            required: true,
            envResolvable: true,
          },
          {
            key: 'smtpPassword',
            label: 'smtpPassword',
            kind: 'secret',
            required: true,
            envResolvable: true,
          },
          {
            key: 'privatePolicy',
            label: 'Private Policy',
            kind: 'enum',
            required: true,
            default: 'allowlist',
            options: [
              { value: 'disabled', label: 'Disabled' },
              { value: 'allowlist', label: 'Allowlist' },
              { value: 'open', label: 'Open' },
            ],
          },
          {
            key: 'allowedUsers',
            label: 'Allowed Users',
            kind: 'string-list',
          },
          // Injected by the registry because the plugin does not declare it.
          // Email builds every envelope with isGroup:false, so it is inert.
          {
            key: 'groupPolicy',
            label: 'Group Policy',
            kind: 'enum',
            required: true,
            default: 'disabled',
            options: [
              { value: 'disabled', label: 'Disabled' },
              { value: 'pairing', label: 'Pairing' },
              { value: 'allowlist', label: 'Allowlist' },
              { value: 'open', label: 'Open' },
            ],
          },
        ],
      },
    ],
    channels: {
      revision: '1',
      instances: {
        'agent-mail': {
          name: 'agent-mail',
          config: {
            type: 'email',
            address: 'agent@example.com',
            imapHost: 'imap.example.com',
            privatePolicy: 'allowlist',
          },
          secrets: {
            imapPassword: { present: true, source: 'environment' },
            smtpPassword: { present: true, source: 'environment' },
          },
          startsWithServe: false,
          runtime: { state: 'connected' },
        },
      },
    },
  });
  await page.addInitScript(() => {
    window.sessionStorage.setItem('qwen-daemon-token', 'e2e-token');
  });
  const daemon = await installMockDaemon(page, scenario, {
    baseURL: String(testInfo.project.use.baseURL),
  });

  await page.goto(`/session/${encodeURIComponent(scenario.sessionId)}`);
  await expect(
    page.locator('[data-web-shell-root]:not([data-web-shell-gate])'),
  ).toBeVisible();
  const connection = await daemon.sse.waitForConnection(scenario.sessionId);
  await daemon.sendEvent(
    replayCompleteEvent({ sessionId: connection.sessionId }),
  );
  await expect(page.getByText('Loading...')).toHaveCount(0);

  await page.getByRole('button', { name: 'Channels', exact: true }).click();

  // The instance list filtered on the same allowlist as the picker, so a
  // running Email channel used to be absent from the page entirely.
  await expect(
    page.getByRole('button', { name: 'Edit agent-mail' }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Configure Email' }).click();
  const editor = page.getByRole('dialog');
  await expect(
    editor.getByRole('heading', { name: 'Configure Email' }),
  ).toBeVisible();
  // Locate by role and accessible name, not by label text: FieldShell appends
  // an aria-hidden "*" to every required label, so the label's text is
  // "IMAP Host*" and an exact getByLabel matches nothing. The accessible name
  // skips aria-hidden content, so an exact role name matches the control.
  await expect(
    editor.getByRole('textbox', { name: 'IMAP Host', exact: true }),
  ).toBeVisible();
  await expect(
    editor.getByRole('textbox', { name: 'Mailbox Address', exact: true }),
  ).toBeVisible();
  await expect(
    editor.getByRole('combobox', {
      name: 'Direct message policy',
      exact: true,
    }),
  ).toBeVisible();
  // Substring name matchers on purpose: an exact matcher would also miss a
  // rendered "Group policy*", letting this guard pass while the control it
  // forbids is on screen. Cover the whole group axis, not just the policy.
  await expect(
    editor.getByRole('combobox', { name: /Group policy/ }),
  ).toHaveCount(0);
  await expect(
    editor.getByRole('textbox', { name: /Allowed group IDs/ }),
  ).toHaveCount(0);
  await expect(
    editor.getByRole('combobox', { name: /Who can talk in groups/ }),
  ).toHaveCount(0);
});

async function configureGenericWebhook(page: Page, testInfo: TestInfo) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  const webhookType = 'generic-webhook';
  const webhookUrl = '$GENERIC_WEBHOOK_URL';
  const bearerToken = '$GENERIC_BEARER_TOKEN';
  const config = { type: webhookType, allowPrivateNetwork: true };
  const primaryWorkspaceCwd = '/tmp/qwen-web-shell-e2e';
  const workspaceCwd = '/tmp/qwen-outbound-webhook-secondary';
  const scenario = createWebShellDaemonScenario({
    channels: { revision: '7', instances: {} },
    capabilities: {
      features: [
        'session_events',
        'session_source_metadata',
        'channel_management',
        'channel_delivery',
      ],
      workspaces: [
        {
          id: 'primary',
          cwd: primaryWorkspaceCwd,
          displayName: 'Main workspace',
          primary: true,
          trusted: true,
        },
        {
          id: 'secondary',
          cwd: workspaceCwd,
          displayName: 'Notification workspace',
          primary: false,
          trusted: true,
        },
      ],
    },
    channelTypes: [
      {
        type: webhookType,
        displayName: 'Generic Webhook',
        manageable: true,
        outboundOnly: true,
        defaultDeliveryTarget: {
          type: 'chat',
          id: 'default',
          label: 'Configured endpoint',
        },
        fields: [
          {
            key: 'webhookUrl',
            label: 'Webhook URL',
            kind: 'secret',
            required: true,
            envResolvable: true,
          },
          {
            key: 'bearerToken',
            label: 'Bearer token',
            kind: 'secret',
            envResolvable: true,
          },
          {
            key: 'allowPrivateNetwork',
            label: 'Allow local and private endpoints',
            kind: 'boolean',
          },
        ],
      },
    ],
  });
  const daemon = await installMockDaemon(page, scenario, {
    baseURL: String(testInfo.project.use.baseURL),
  });
  await page.route('**/workspace/models', (route) =>
    route.fulfill({ json: { models: [] } }),
  );
  await page.addInitScript(() => {
    window.sessionStorage.setItem('qwen-daemon-token', 'e2e-token');
  });
  let primarySnapshotRequests = 0;
  await page.route(
    (url) =>
      url.pathname ===
      `/workspaces/${encodeURIComponent(primaryWorkspaceCwd)}/channels`,
    async (route) => {
      if (route.request().method() !== 'GET') {
        await route.fallback();
        return;
      }
      primarySnapshotRequests += 1;
      await route.fulfill({ json: { revision: '1', instances: {} } });
    },
  );
  await page.route(
    /\/workspaces\/[^/]+\/channels\/notices\/(start|stop)$/,
    async (route) => {
      const path = new URL(route.request().url()).pathname;
      expect(path).toMatch(
        new RegExp(
          `^/workspaces/${encodeURIComponent(workspaceCwd)}/channels/notices/(start|stop)$`,
        ),
      );
      const instance = scenario.channels.instances['notices'];
      instance.runtime = {
        state: path.endsWith('/start') ? 'connected' : 'stopped',
      };
      await route.fulfill({ json: { snapshot: scenario.channels, instance } });
    },
  );

  await page.goto(`/session/${encodeURIComponent(scenario.sessionId)}`);
  await expect(page).toHaveTitle('Qwen Code Web chat');
  await expect(page).toHaveURL(new RegExp(`/session/${scenario.sessionId}$`));
  await expect(
    page.locator('[data-web-shell-root]:not([data-web-shell-gate])'),
  ).toBeVisible();
  const connection = await daemon.sse.waitForConnection(scenario.sessionId);
  await daemon.sendEvent(
    replayCompleteEvent({ sessionId: connection.sessionId }),
  );
  await expect(page.getByText('Loading...')).toHaveCount(0);
  await page.getByRole('button', { name: 'Channels', exact: true }).click();
  await expect(
    page.getByTestId(`channel-platform-${webhookType}`),
  ).toBeVisible();
  await expect.poll(() => primarySnapshotRequests).toBeGreaterThan(0);
  await page
    .getByRole('button', { name: 'Configure Generic Webhook', exact: true })
    .click();
  const editor = page.getByRole('dialog');
  await expect(
    editor.getByRole('heading', {
      name: 'Configure Generic Webhook',
    }),
  ).toBeVisible();
  await expect(editor.getByText('Access control', { exact: true })).toHaveCount(
    0,
  );
  await expect(
    editor.getByText('Conversation management', { exact: true }),
  ).toHaveCount(0);
  await expect(editor.getByText('Pairing', { exact: true })).toHaveCount(0);
  await editor.getByLabel('Workspace').click();
  await page.getByRole('option', { name: 'Notification workspace' }).click();
  await expect(editor.getByLabel('Workspace')).toContainText(
    'Notification workspace',
  );
  await editor.getByLabel('Instance name').fill('notices');
  await editor.getByLabel('Webhook URL', { exact: false }).fill(webhookUrl);
  await editor.getByLabel('Bearer token', { exact: false }).fill(bearerToken);
  await expect(
    editor.getByRole('switch', { name: 'Allow local and private endpoints' }),
  ).toHaveCount(0);
  await editor.getByRole('button', { name: 'Advanced settings' }).click();
  const privateNetwork = editor.getByRole('switch', {
    name: 'Allow local and private endpoints',
  });
  await expect(privateNetwork).not.toBeChecked();
  await privateNetwork.check();
  await expect(editor).toContainText(
    'Localhost refers to the Qwen Code daemon host or container.',
  );
  await expect(editor.getByRole('button', { name: /send.*test/i })).toHaveCount(
    0,
  );
  await page.screenshot({
    path: testInfo.outputPath('outbound-channel-editor.png'),
  });
  await editor.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(editor).toHaveCount(0);
  const upsert = daemon.requests.find(
    (request) =>
      request.method === 'PUT' && request.path.endsWith('/channels/notices'),
  );
  expect(upsert?.path).toBe(
    `/workspaces/${encodeURIComponent(workspaceCwd)}/channels/notices`,
  );
  expect(upsert?.body).toEqual({
    expectedRevision: '7',
    config,
    secrets: {
      webhookUrl: { operation: 'replace', value: webhookUrl },
      bearerToken: { operation: 'replace', value: bearerToken },
    },
  });
  const card = page
    .locator('[data-slot="card"]')
    .filter({ has: page.getByText('notices', { exact: true }) });
  await card.getByRole('button', { name: 'Edit notices', exact: true }).click();
  await expect(editor.getByLabel('Webhook URL', { exact: false })).toHaveCount(
    0,
  );
  await expect(editor.getByLabel('Bearer token', { exact: false })).toHaveCount(
    0,
  );
  await editor.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(editor).toHaveCount(0);
  const updates = () =>
    daemon.requests.filter(
      (request) =>
        request.method === 'PUT' && request.path.endsWith('/channels/notices'),
    );
  expect(updates().at(-1)?.body).toEqual({
    expectedRevision: expect.any(String),
    config,
    secrets: {
      webhookUrl: { operation: 'preserve' },
      bearerToken: { operation: 'preserve' },
    },
  });
  await card.getByRole('button', { name: 'Edit notices', exact: true }).click();
  await editor
    .getByRole('button', { name: 'Replace', exact: true })
    .first()
    .click();
  await editor
    .getByLabel('Webhook URL', { exact: false })
    .fill(`${webhookUrl}_V2`);
  await editor.getByRole('button', { name: 'Clear', exact: true }).click();
  await editor.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(editor).toHaveCount(0);
  expect(updates().at(-1)?.body).toEqual({
    expectedRevision: expect.any(String),
    config,
    secrets: {
      webhookUrl: { operation: 'replace', value: `${webhookUrl}_V2` },
      bearerToken: { operation: 'clear' },
    },
  });
  await card.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(card.getByText('Ready to send', { exact: true })).toBeVisible();
  expect(
    daemon.requests.filter(
      (request) =>
        request.method === 'POST' &&
        /\/session$|\/standalone\/sessions$|\/prompt$/.test(request.path),
    ),
  ).toHaveLength(0);
  await page.screenshot({
    path: testInfo.outputPath('outbound-channel-ready.png'),
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await card.scrollIntoViewIfNeeded();
  await page.screenshot({
    path: testInfo.outputPath('outbound-channel-mobile.png'),
  });
  await card.getByRole('button', { name: 'Edit notices', exact: true }).click();
  await expect(privateNetwork).toBeChecked();
  await privateNetwork.uncheck();
  const width = await editor.evaluate((element) => ({
    client: element.clientWidth,
    scroll: element.scrollWidth,
  }));
  expect(width.scroll).toBeLessThanOrEqual(width.client);
  await page.screenshot({
    path: testInfo.outputPath('generic-webhook-editor-mobile.png'),
  });
  await editor.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(editor).toHaveCount(0);
  expect(updates().at(-1)?.body).toMatchObject({
    config: { type: webhookType, allowPrivateNetwork: false },
    secrets: {
      webhookUrl: { operation: 'preserve' },
      bearerToken: { operation: 'clear' },
    },
  });
  await card.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(
    card.getByText('Not ready to send notifications.', { exact: true }),
  ).toBeVisible();
  await expect(card.getByText('Ready to send', { exact: true })).toHaveCount(0);
  await expect(page.locator('vite-error-overlay')).toHaveCount(0);
  expect(errors).toEqual([]);
}

test('configures a Generic Webhook endpoint and preserves secrets in the selected workspace @smoke', async ({
  page,
}, testInfo) => {
  await configureGenericWebhook(page, testInfo);
});
