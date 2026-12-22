/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Mock } from 'vitest';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { updateEventEmitter } from '../utils/updateEventEmitter.js';
import { setUpdateHandler } from './handleAutoUpdate.js';
import { MessageType } from './types.js';

vi.mock('../utils/updateEventEmitter.js', async () => {
  const { EventEmitter } = await import('node:events');
  return {
    updateEventEmitter: new EventEmitter(),
  };
});

describe('setUpdateHandler', () => {
  let addItem: Mock;
  let setUpdateInfo: Mock;

  beforeEach(() => {
    addItem = vi.fn();
    setUpdateInfo = vi.fn();
    updateEventEmitter.removeAllListeners();
  });

  afterEach(() => {
    updateEventEmitter.removeAllListeners();
  });

  it('should call addItem immediately when idle', () => {
    const isIdleRef = { current: true };
    const { cleanup } = setUpdateHandler(addItem, setUpdateInfo, isIdleRef);

    updateEventEmitter.emit('update-success', {
      message: 'Update successful!',
    });

    expect(addItem).toHaveBeenCalledWith(
      {
        type: MessageType.INFO,
        text: 'Update successful!',
      },
      expect.any(Number),
    );

    cleanup();
  });

  it('should use default success message when update-success has no message', () => {
    const isIdleRef = { current: true };
    const { cleanup } = setUpdateHandler(addItem, setUpdateInfo, isIdleRef);

    updateEventEmitter.emit('update-success', {});

    expect(addItem).toHaveBeenCalledWith(
      {
        type: MessageType.INFO,
        text: 'Update successful! The new version will be used on your next run.',
      },
      expect.any(Number),
    );

    cleanup();
  });

  it('should use default failure message when update-failed has no message', () => {
    const isIdleRef = { current: true };
    const { cleanup } = setUpdateHandler(addItem, setUpdateInfo, isIdleRef);

    updateEventEmitter.emit('update-failed', {});

    expect(addItem).toHaveBeenCalledWith(
      {
        type: MessageType.ERROR,
        text: 'Automatic update failed. Please try updating manually.',
      },
      expect.any(Number),
    );

    cleanup();
  });

  it('should render update-failed with warning severity as a warning (#7049)', () => {
    const isIdleRef = { current: true };
    const { cleanup } = setUpdateHandler(addItem, setUpdateInfo, isIdleRef);

    updateEventEmitter.emit('update-failed', {
      message:
        'Update check skipped (registry unreachable) — run /update to retry.',
      severity: 'warning',
    });

    expect(addItem).toHaveBeenCalledWith(
      {
        type: MessageType.WARNING,
        text: 'Update check skipped (registry unreachable) — run /update to retry.',
      },
      expect.any(Number),
    );

    cleanup();
  });

  it('should keep rendering update-failed as an error when severity is explicit error', () => {
    const isIdleRef = { current: true };
    const { cleanup } = setUpdateHandler(addItem, setUpdateInfo, isIdleRef);

    updateEventEmitter.emit('update-failed', {
      message: 'Automatic update failed. Please try updating manually.',
      severity: 'error',
    });

    expect(addItem).toHaveBeenCalledWith(
      {
        type: MessageType.ERROR,
        text: 'Automatic update failed. Please try updating manually.',
      },
      expect.any(Number),
    );

    cleanup();
  });

  it('should defer addItem when not idle (update-success)', () => {
    const isIdleRef = { current: false };
    const { cleanup } = setUpdateHandler(addItem, setUpdateInfo, isIdleRef);

    updateEventEmitter.emit('update-success', {
      message: 'Update successful!',
    });

    expect(addItem).not.toHaveBeenCalled();

    cleanup();
  });

  it('should defer addItem when not idle (update-failed)', () => {
    const isIdleRef = { current: false };
    const { cleanup } = setUpdateHandler(addItem, setUpdateInfo, isIdleRef);

    updateEventEmitter.emit('update-failed', {
      message: 'Update failed',
    });

    expect(addItem).not.toHaveBeenCalled();

    cleanup();
  });

  it('should flush deferred notifications when flush is called', () => {
    const isIdleRef = { current: false };
    const { cleanup, flush } = setUpdateHandler(
      addItem,
      setUpdateInfo,
      isIdleRef,
    );

    updateEventEmitter.emit('update-success', {
      message: 'Update successful!',
    });

    expect(addItem).not.toHaveBeenCalled();

    isIdleRef.current = true;
    flush();

    expect(addItem).toHaveBeenCalledWith(
      {
        type: MessageType.INFO,
        text: 'Update successful!',
      },
      expect.any(Number),
    );

    cleanup();
  });

  it('should flush update-failed notifications correctly', () => {
    const isIdleRef = { current: false };
    const { cleanup, flush } = setUpdateHandler(
      addItem,
      setUpdateInfo,
      isIdleRef,
    );

    updateEventEmitter.emit('update-failed', {
      message: 'Update failed',
    });

    expect(addItem).not.toHaveBeenCalled();

    flush();

    expect(addItem).toHaveBeenCalledWith(
      {
        type: MessageType.ERROR,
        text: 'Update failed',
      },
      expect.any(Number),
    );

    cleanup();
  });

  it('should flush multiple deferred notifications in order', () => {
    const isIdleRef = { current: false };
    const { cleanup, flush } = setUpdateHandler(
      addItem,
      setUpdateInfo,
      isIdleRef,
    );

    updateEventEmitter.emit('update-info', { message: 'Info message' });
    updateEventEmitter.emit('update-success', { message: 'Success!' });

    expect(addItem).not.toHaveBeenCalled();

    flush();

    expect(addItem).toHaveBeenCalledTimes(2);
    expect(addItem).toHaveBeenNthCalledWith(
      1,
      { type: MessageType.INFO, text: 'Info message' },
      expect.any(Number),
    );
    expect(addItem).toHaveBeenNthCalledWith(
      2,
      {
        type: MessageType.INFO,
        text: 'Success!',
      },
      expect.any(Number),
    );

    cleanup();
  });

  it('should clear pending notifications on cleanup', () => {
    const isIdleRef = { current: false };
    const { cleanup, flush } = setUpdateHandler(
      addItem,
      setUpdateInfo,
      isIdleRef,
    );

    updateEventEmitter.emit('update-success', { message: 'Success!' });
    expect(addItem).not.toHaveBeenCalled();

    cleanup();
    flush();

    // Pending queue was cleared by cleanup, so addItem should not be called
    expect(addItem).not.toHaveBeenCalled();
  });

  it('should be a no-op when flushing an empty queue', () => {
    const isIdleRef = { current: true };
    const { cleanup, flush } = setUpdateHandler(
      addItem,
      setUpdateInfo,
      isIdleRef,
    );

    flush();

    expect(addItem).not.toHaveBeenCalled();

    cleanup();
  });

  it('should deliver immediately after transitioning from busy to idle', () => {
    const isIdleRef = { current: false };
    const { cleanup, flush } = setUpdateHandler(
      addItem,
      setUpdateInfo,
      isIdleRef,
    );

    // First event while busy — deferred
    updateEventEmitter.emit('update-info', { message: 'Deferred msg' });
    expect(addItem).not.toHaveBeenCalled();

    // Transition to idle
    isIdleRef.current = true;

    // Next event while idle — delivered immediately
    updateEventEmitter.emit('update-info', { message: 'Immediate msg' });
    expect(addItem).toHaveBeenCalledTimes(1);
    expect(addItem).toHaveBeenCalledWith(
      { type: MessageType.INFO, text: 'Immediate msg' },
      expect.any(Number),
    );

    // The earlier deferred message should still be in the queue
    flush();
    expect(addItem).toHaveBeenCalledTimes(2);
    expect(addItem).toHaveBeenNthCalledWith(
      2,
      { type: MessageType.INFO, text: 'Deferred msg' },
      expect.any(Number),
    );

    cleanup();
  });
});
