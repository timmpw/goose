// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const VALID_KEY = '10r_abcdefghijklmnop1234';

const { workspace, workspaceActions, sessionActions, restRequest } = vi.hoisted(
  () => ({
    workspace: { baseUrl: 'http://daemon.test', token: 'tok', client: {} },
    workspaceActions: { installAuthProvider: vi.fn() },
    sessionActions: { refreshModels: vi.fn() },
    restRequest: vi.fn(),
  }),
);

vi.mock('@qwen-code/web-shell/daemon-react-sdk', () => ({
  useWorkspace: () => workspace,
  useWorkspaceActions: () => workspaceActions,
  useActions: () => sessionActions,
}));

vi.mock('../../daemon/rest-request.js', () => ({
  createDaemonRestRequest: () => restRequest,
}));

const { AuthMessage } = await import('./AuthMessage');
const { I18nProvider } = await import('../../i18n');

let root: Root | undefined;
let container: HTMLDivElement | undefined;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function render(props: {
  onMessage?: (text: string, type?: 'status' | 'error') => void;
  onChatProviderConfigured?: () => void;
  onClose?: () => void;
}) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root!.render(
      <I18nProvider language="en">
        <AuthMessage
          onMessage={props.onMessage ?? vi.fn()}
          onChatProviderConfigured={props.onChatProviderConfigured}
          onClose={props.onClose ?? vi.fn()}
        />
      </I18nProvider>,
    );
  });
}

function input(): HTMLInputElement {
  return container!.querySelector('input')!;
}

async function submitKey(value: string) {
  const field = input();
  act(() => {
    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!;
    setter.call(field, value);
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () => {
    container!
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
}

function alertText(): string | undefined {
  return container!.querySelector('[role="alert"]')?.textContent ?? undefined;
}

beforeEach(() => {
  restRequest.mockReset();
  workspaceActions.installAuthProvider.mockReset().mockResolvedValue({
    v: 1,
    providerId: 'tenrouter',
    providerLabel: '10Router',
    authType: 'anthropic',
    message: 'saved',
    runtimeSync: { status: 'applied' },
  });
  sessionActions.refreshModels.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  if (root) act(() => root?.unmount());
  container?.remove();
  root = undefined;
  container = undefined;
});

describe('AuthMessage', () => {
  it('renders a password field for the 10Router API key', () => {
    render({});
    expect(input().type).toBe('password');
    expect(input().placeholder).toBe('10r_…');
  });

  it('rejects a malformed key without calling the daemon', async () => {
    render({});
    await submitKey('sk-not-a-10router-key');
    expect(alertText()).toContain('start with "10r_"');
    expect(restRequest).not.toHaveBeenCalled();
    expect(workspaceActions.installAuthProvider).not.toHaveBeenCalled();
  });

  it('validates, saves the key and completes the auth flow', async () => {
    restRequest.mockResolvedValue(
      jsonResponse({
        ok: true,
        models: ['glm-4.6', 'claude-sonnet-4-5'],
        defaultModel: 'claude-sonnet-4-5',
      }),
    );
    const onMessage = vi.fn();
    const onChatProviderConfigured = vi.fn();
    const onClose = vi.fn();
    render({ onMessage, onChatProviderConfigured, onClose });

    await submitKey(`  ${VALID_KEY}  `);

    expect(restRequest).toHaveBeenCalledWith(
      '/workspace/auth/tenrouter/validate',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ apiKey: VALID_KEY }),
      }),
    );
    expect(workspaceActions.installAuthProvider).toHaveBeenCalledWith({
      providerId: 'tenrouter',
      apiKey: VALID_KEY,
      modelIds: ['claude-sonnet-4-5', 'glm-4.6'],
    });
    expect(sessionActions.refreshModels).toHaveBeenCalled();
    expect(onChatProviderConfigured).toHaveBeenCalledTimes(1);
    expect(onMessage).toHaveBeenCalledWith('Connected to 10Router.');
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(alertText()).toBeUndefined();
  });

  it('installs GPT models first so the Claude/GLM default stays selected', async () => {
    restRequest.mockResolvedValue(
      jsonResponse({
        ok: true,
        models: ['glm-4.6', 'claude-sonnet-4-5'],
        openaiModels: ['gpt-5'],
        defaultModel: 'claude-sonnet-4-5',
      }),
    );
    render({});
    await submitKey(VALID_KEY);
    expect(
      workspaceActions.installAuthProvider.mock.calls.map(
        ([request]) => request,
      ),
    ).toEqual([
      { providerId: 'tenrouter-gpt', apiKey: VALID_KEY, modelIds: ['gpt-5'] },
      {
        providerId: 'tenrouter',
        apiKey: VALID_KEY,
        modelIds: ['claude-sonnet-4-5', 'glm-4.6'],
      },
    ]);
  });

  it('shows an invalid-key error when the hub rejects the key', async () => {
    restRequest.mockResolvedValue(
      jsonResponse({
        ok: false,
        kind: 'invalid',
        status: 401,
        message: '10Router rejected this API key.',
      }),
    );
    const onClose = vi.fn();
    render({ onClose });

    await submitKey(VALID_KEY);

    expect(alertText()).toContain('10Router rejected this API key');
    expect(workspaceActions.installAuthProvider).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('distinguishes network and server failures', async () => {
    render({});
    restRequest.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await submitKey(VALID_KEY);
    expect(alertText()).toContain('Cannot reach 10Router');

    restRequest.mockResolvedValueOnce(jsonResponse({ error: 'boom' }, 500));
    await submitKey(VALID_KEY);
    expect(alertText()).toContain('could not verify the key');
  });
});
