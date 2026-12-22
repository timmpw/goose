// @vitest-environment jsdom
import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { flush, mockStore, renderApp, testState } from './test/app-fixture';

describe('App /bug without a host bug reporter', () => {
  it('shows the report instead of opening an external URL', async () => {
    const invoke = vi.fn().mockResolvedValue(undefined);
    const previousTauri = (window as { __TAURI__?: unknown }).__TAURI__;
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(null);
    (window as { __TAURI__?: unknown }).__TAURI__ = { core: { invoke } };
    try {
      renderApp({});
      await flush();
      mockStore.dispatch.mockClear();

      await act(async () => {
        testState.latestChatEditorProps?.onSubmit('/bug desktop motion bug');
        await vi.waitFor(() => {
          expect(mockStore.dispatch).toHaveBeenCalledWith([
            expect.objectContaining({
              type: 'status',
              text: expect.stringContaining('No bug report URL is configured.'),
            }),
          ]);
        });
      });

      expect(openSpy).not.toHaveBeenCalled();
      expect(invoke).not.toHaveBeenCalledWith(
        'plugin:opener|open_url',
        expect.anything(),
      );
      expect(mockStore.dispatch).toHaveBeenCalledWith([
        expect.objectContaining({
          text: expect.stringContaining('desktop motion bug'),
        }),
      ]);
    } finally {
      openSpy.mockRestore();
      if (previousTauri === undefined) {
        delete (window as { __TAURI__?: unknown }).__TAURI__;
      } else {
        (window as { __TAURI__?: unknown }).__TAURI__ = previousTauri;
      }
    }
  });
});
