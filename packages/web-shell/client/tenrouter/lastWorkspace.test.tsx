// @vitest-environment jsdom
/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanupReact, mountReact, rerenderReact } from '../test/reactHarness';
import {
  readLastWorkspace,
  rememberLastWorkspace,
  useLastWorkspace,
} from './lastWorkspace';

const workspaces = [
  { cwd: '/home/me/primary', primary: true, trusted: true },
  { cwd: '/home/me/project', trusted: true },
  { cwd: '/home/me/untrusted', trusted: false },
];

type Props = Partial<Parameters<typeof useLastWorkspace>[0]> & {
  switchWorkspace: (cwd: string) => unknown;
};

function Harness(props: Props) {
  useLastWorkspace({
    ready: true,
    sessionId: undefined,
    sessionWorkspaceCwd: undefined,
    draftWorkspaceCwd: undefined,
    pinnedWorkspaceCwd: undefined,
    workspaces,
    ...props,
  });
  return null;
}

afterEach(() => {
  cleanupReact();
  localStorage.clear();
});

describe('last used workspace', () => {
  it('opens a fresh draft in the remembered folder once', () => {
    rememberLastWorkspace('/home/me/project');
    const switchWorkspace = vi.fn();
    const container = mountReact(<Harness switchWorkspace={switchWorkspace} />);
    rerenderReact(
      container,
      <Harness
        switchWorkspace={switchWorkspace}
        draftWorkspaceCwd="/home/me/primary"
      />,
    );
    expect(switchWorkspace).toHaveBeenCalledTimes(1);
    expect(switchWorkspace).toHaveBeenCalledWith('/home/me/project');
  });

  it('waits for the connection and skips untrusted or pinned folders', () => {
    const switchWorkspace = vi.fn();
    rememberLastWorkspace('/home/me/untrusted');
    const container = mountReact(
      <Harness ready={false} switchWorkspace={switchWorkspace} />,
    );
    rerenderReact(container, <Harness switchWorkspace={switchWorkspace} />);
    cleanupReact();
    rememberLastWorkspace('/home/me/project');
    mountReact(
      <Harness
        pinnedWorkspaceCwd="/home/me/primary"
        switchWorkspace={switchWorkspace}
      />,
    );
    expect(switchWorkspace).not.toHaveBeenCalled();
  });

  it('remembers the folder of the attached session and of the draft', () => {
    const switchWorkspace = vi.fn();
    const container = mountReact(
      <Harness
        sessionId="s1"
        sessionWorkspaceCwd="/home/me/project"
        switchWorkspace={switchWorkspace}
      />,
    );
    expect(readLastWorkspace()).toBe('/home/me/project');
    rerenderReact(
      container,
      <Harness
        draftWorkspaceCwd="/home/me/primary"
        switchWorkspace={switchWorkspace}
      />,
    );
    expect(readLastWorkspace()).toBe('/home/me/primary');
    expect(switchWorkspace).not.toHaveBeenCalled();
  });
});
