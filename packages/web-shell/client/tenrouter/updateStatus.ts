/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { isDesktopShell } from '../utils/externalOpen';

export type DesktopUpdateStatus =
  | { state: 'idle' }
  | { state: 'checking' }
  | { state: 'upToDate' }
  | { state: 'downloading'; version: string; percent: number | null }
  | { state: 'ready'; version: string }
  | { state: 'installing'; version: string }
  | { state: 'error'; message: string };

export interface DesktopUpdateSnapshot {
  currentVersion: string;
  status: DesktopUpdateStatus;
}

export const DESKTOP_UPDATE_STATUS_EVENT = 'desktop-update-status';

type TauriInvoke = (
  command: string,
  args?: Record<string, unknown>,
) => Promise<unknown>;
type TauriListen = (
  event: string,
  handler: (event: { payload: unknown }) => void,
) => Promise<() => void>;

interface TauriGlobal {
  core?: { invoke?: TauriInvoke };
  event?: { listen?: TauriListen };
}

function tauri(): TauriGlobal | undefined {
  return (window as { __TAURI__?: TauriGlobal }).__TAURI__;
}

function invoke(command: string): Promise<unknown> {
  const call = tauri()?.core?.invoke;
  if (typeof call !== 'function') {
    return Promise.reject(new Error('The desktop bridge is unavailable.'));
  }
  return call(command);
}

export function isDesktopUpdateSnapshot(
  value: unknown,
): value is DesktopUpdateSnapshot {
  if (!value || typeof value !== 'object') return false;
  const snapshot = value as Partial<DesktopUpdateSnapshot>;
  return (
    typeof snapshot.currentVersion === 'string' &&
    typeof snapshot.status === 'object' &&
    snapshot.status !== null &&
    typeof (snapshot.status as { state?: unknown }).state === 'string'
  );
}

export interface DesktopUpdateController {
  snapshot: DesktopUpdateSnapshot | null;
  checkNow: () => Promise<void>;
  installNow: () => Promise<void>;
  installError: string | null;
}

/** Live desktop update status; inert (null snapshot) outside the desktop. */
export function useDesktopUpdate(): DesktopUpdateController {
  const [snapshot, setSnapshot] = useState<DesktopUpdateSnapshot | null>(null);
  const [installError, setInstallError] = useState<string | null>(null);

  useEffect(() => {
    if (!isDesktopShell()) return undefined;
    let disposed = false;
    let unlisten: (() => void) | undefined;
    const accept = (value: unknown) => {
      if (!disposed && isDesktopUpdateSnapshot(value)) setSnapshot(value);
    };
    invoke('update_state').then(accept, () => undefined);
    const listen = tauri()?.event?.listen;
    if (typeof listen === 'function') {
      listen(DESKTOP_UPDATE_STATUS_EVENT, ({ payload }) => accept(payload))
        .then((stop) => {
          if (disposed) stop();
          else unlisten = stop;
        })
        .catch(() => undefined);
    }
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);

  const checkNow = useCallback(async () => {
    setInstallError(null);
    const value = await invoke('check_updates_now').catch(() => null);
    if (isDesktopUpdateSnapshot(value)) setSnapshot(value);
  }, []);

  const installNow = useCallback(async () => {
    setInstallError(null);
    try {
      await invoke('install_update');
    } catch (error) {
      setInstallError(error instanceof Error ? error.message : String(error));
    }
  }, []);

  return { snapshot, checkNow, installNow, installError };
}
