/**
 * @license
 * Copyright 2025 Qwen
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ProviderUsage } from '../../services/provider-usage.js';
import type { VoicePinnedLookup } from '../../services/voice-transcriber.js';

export interface VoiceStreamConfig {
  /** HTTPS base URL of the configured provider; its host derives the wss URL. */
  baseUrl: string;
  apiKey?: string;
  model: string;
  /** Optional BCP-47-ish language code. */
  language?: string;
  /** Optional contextual bias text for providers that support corpus prompts. */
  keytermsContext?: string;
}

export interface VoiceStreamCallbacks {
  /** The full running transcript (committed sentences + current partial). */
  onInterim?: (text: string) => void;
  /** Terminal stream errors that arrive while recording, before finish(). */
  onError?: (error: Error) => void;
  /** Billed usage of a transcribed segment, when the provider reports it. */
  onUsage?: (usage: ProviderUsage, model: string) => void;
}

export interface VoiceStreamSession {
  pushAudio: (pcm: Uint8Array) => void;
  /** Flush, wait for the final result, and return the full transcript. */
  finish: () => Promise<string>;
  abort: () => void;
}

export interface SocketLike {
  readyState: number;
  OPEN: number;
  bufferedAmount?: number;
  send: (data: string | Uint8Array) => void;
  close: () => void;
  on: (event: string, cb: (...args: unknown[]) => void) => void;
}

export interface VoiceStreamDeps {
  createWebSocket?: (
    url: string,
    options: { headers: Record<string, string>; lookup?: VoicePinnedLookup },
  ) => SocketLike;
  abortSignal?: AbortSignal;
  lookup?: VoicePinnedLookup;
}

export function deriveWebSocketBase(baseUrl: string): string {
  const url = new URL(baseUrl);
  const wsScheme = url.protocol === 'https:' ? 'wss:' : 'ws:';
  let prefix = url.pathname.replace(/\/+$/, '');
  if (prefix.endsWith('/compatible-mode/v1')) {
    prefix = prefix.slice(0, -'/compatible-mode/v1'.length);
  } else if (prefix.endsWith('/v1')) {
    prefix = prefix.slice(0, -'/v1'.length);
  }
  return `${wsScheme}//${url.host}${prefix}`;
}
