/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef } from 'react';

const LAST_WORKSPACE_KEY = 'tenrouter:last-workspace';

export function readLastWorkspace(): string | undefined {
  try {
    return localStorage.getItem(LAST_WORKSPACE_KEY) || undefined;
  } catch {
    return undefined;
  }
}

export function rememberLastWorkspace(cwd: string): void {
  try {
    localStorage.setItem(LAST_WORKSPACE_KEY, cwd);
  } catch {
    // Storage can be unavailable (private mode, quota); nothing to restore then.
  }
}

interface WorkspaceEntry {
  cwd: string;
  primary?: boolean;
  trusted?: boolean;
}

/**
 * Remembers the folder the user last worked in and, when the shell opens on
 * a fresh draft, points that draft at it instead of the daemon's primary
 * workspace. "New chat" already inherits the current folder, so restoring
 * once per page load is enough.
 */
export function useLastWorkspace({
  ready,
  sessionId,
  sessionWorkspaceCwd,
  draftWorkspaceCwd,
  pinnedWorkspaceCwd,
  workspaces,
  switchWorkspace,
}: {
  /** The connection settled: no session attach or transcript load pending. */
  ready: boolean;
  sessionId: string | undefined;
  sessionWorkspaceCwd: string | undefined;
  /** The folder the unsent draft targets, when one is chosen. */
  draftWorkspaceCwd: string | undefined;
  /** A host-chosen or locked folder that must win over the remembered one. */
  pinnedWorkspaceCwd: string | undefined;
  workspaces: readonly WorkspaceEntry[];
  switchWorkspace: (cwd: string) => unknown;
}) {
  const settledRef = useRef(false);

  useEffect(() => {
    if (settledRef.current) return;
    if (sessionId || pinnedWorkspaceCwd) {
      settledRef.current = true;
      return;
    }
    if (!ready || workspaces.length === 0) return;
    settledRef.current = true;
    const last = readLastWorkspace();
    if (!last || last === draftWorkspaceCwd) return;
    if (!workspaces.some((entry) => entry.cwd === last && entry.trusted)) {
      return;
    }
    void switchWorkspace(last);
  }, [
    ready,
    sessionId,
    pinnedWorkspaceCwd,
    workspaces,
    draftWorkspaceCwd,
    switchWorkspace,
  ]);

  const cwd = sessionId ? sessionWorkspaceCwd : draftWorkspaceCwd;
  useEffect(() => {
    if (settledRef.current && cwd) rememberLastWorkspace(cwd);
  }, [cwd]);
}
