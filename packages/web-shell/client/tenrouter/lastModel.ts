/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, type MutableRefObject } from 'react';

const LAST_MODEL_KEY = 'tenrouter:last-model';

export function readLastModel(): string | undefined {
  try {
    return localStorage.getItem(LAST_MODEL_KEY) || undefined;
  } catch {
    return undefined;
  }
}

export function rememberLastModel(modelId: string): void {
  if (!modelId) return;
  try {
    localStorage.setItem(LAST_MODEL_KEY, modelId);
  } catch {
    // Storage can be unavailable (private mode, quota); the picker still works.
  }
}

/**
 * Starts every new chat draft on the model the user picked last. Runs only
 * while no session is attached, and never overrides a different model the
 * user already chose for this draft.
 */
export function useRestoreLastModel({
  sessionId,
  models,
  currentModel,
  explicitSelectionRef,
  selectModel,
}: {
  sessionId: string | undefined;
  models: readonly { id: string }[] | undefined;
  currentModel: string;
  explicitSelectionRef: MutableRefObject<string | undefined>;
  selectModel: (modelId: string) => void;
}) {
  useEffect(() => {
    if (sessionId || !models?.length) return;
    const last = readLastModel();
    if (!last || last === currentModel) return;
    const explicit = explicitSelectionRef.current;
    if (explicit !== undefined && explicit !== last) return;
    if (!models.some((model) => model.id === last)) return;
    selectModel(last);
  }, [sessionId, models, currentModel, explicitSelectionRef, selectModel]);
}
