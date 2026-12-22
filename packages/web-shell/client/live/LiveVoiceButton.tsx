/**
 * @license
 * Copyright 2025 Qwen
 * SPDX-License-Identifier: Apache-2.0
 */

import { forwardRef, useEffect, useImperativeHandle } from 'react';

export interface LiveVoiceButtonProps {
  hideInactiveTrigger?: boolean;
  portalContainer?: HTMLElement | null;
  portalVariant?: 'sidebar' | 'collapsed';
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onSupportedChange?: (supported: boolean) => void;
  onActiveChange?: (active: boolean) => void;
  onRequestFocusFallback?: () => void;
}

export interface LiveVoiceButtonHandle {
  prepareOpenFromGesture: () => void;
}

// Live Voice is not part of this build: the button never renders and always
// reports itself unsupported so the composer hides every Live entry point.
export const LiveVoiceButton = forwardRef<
  LiveVoiceButtonHandle,
  LiveVoiceButtonProps
>(function LiveVoiceButton({ onSupportedChange, onActiveChange }, ref) {
  useImperativeHandle(ref, () => ({ prepareOpenFromGesture: () => {} }), []);
  useEffect(() => {
    onSupportedChange?.(false);
    onActiveChange?.(false);
  }, [onSupportedChange, onActiveChange]);
  return null;
});
