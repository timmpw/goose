// @vitest-environment jsdom
/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

import { useRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanupReact, mountReact, rerenderReact } from '../test/reactHarness';
import {
  readLastModel,
  rememberLastModel,
  useRestoreLastModel,
} from './lastModel';

const models = [
  { id: 'claude-opus-5-5(anthropic)' },
  { id: 'glm-4.6(anthropic)' },
];

function Harness(props: {
  sessionId?: string;
  currentModel: string;
  explicit?: string;
  selectModel: (id: string) => void;
}) {
  const explicitRef = useRef<string | undefined>(props.explicit);
  explicitRef.current = props.explicit;
  useRestoreLastModel({
    sessionId: props.sessionId,
    models,
    currentModel: props.currentModel,
    explicitSelectionRef: explicitRef,
    selectModel: props.selectModel,
  });
  return null;
}

afterEach(() => {
  cleanupReact();
  localStorage.clear();
});

describe('last selected model', () => {
  it('round-trips through localStorage', () => {
    expect(readLastModel()).toBeUndefined();
    rememberLastModel('glm-4.6(anthropic)');
    expect(readLastModel()).toBe('glm-4.6(anthropic)');
  });

  it('starts a new draft on the remembered model', () => {
    rememberLastModel('glm-4.6(anthropic)');
    const selectModel = vi.fn();
    mountReact(
      <Harness
        currentModel="claude-opus-5-5(anthropic)"
        selectModel={selectModel}
      />,
    );
    expect(selectModel).toHaveBeenCalledWith('glm-4.6(anthropic)');
  });

  it('leaves attached sessions, explicit picks and unknown models alone', () => {
    const selectModel = vi.fn();
    rememberLastModel('glm-4.6(anthropic)');
    const container = mountReact(
      <Harness
        sessionId="s1"
        currentModel="claude-opus-5-5(anthropic)"
        selectModel={selectModel}
      />,
    );
    rerenderReact(
      container,
      <Harness
        currentModel="claude-opus-5-5(anthropic)"
        explicit="claude-opus-5-5(anthropic)"
        selectModel={selectModel}
      />,
    );
    rememberLastModel('gone-model(anthropic)');
    rerenderReact(
      container,
      <Harness currentModel="glm-4.6(anthropic)" selectModel={selectModel} />,
    );
    expect(selectModel).not.toHaveBeenCalled();
  });
});
