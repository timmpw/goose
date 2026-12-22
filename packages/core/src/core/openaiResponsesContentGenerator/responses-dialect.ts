/**
 * @license
 * Copyright 2026 Qwen Team
 * SPDX-License-Identifier: Apache-2.0
 */

export type ResponsesWireDialectName = 'openai';

export type ResponsesInlineAudioEncoding = 'raw_base64' | 'data_uri';

/**
 * Pure declarative wire-capability descriptor for an OpenAI Responses API
 * endpoint. Keeps `responses-converter.ts` free of vendor-name conditionals
 * and allows future Responses endpoints (e.g. vLLM, SGLang, Azure, xAI) to
 * declare their wire quirks without an OOP provider hierarchy.
 */
export interface ResponsesWireDialect {
  readonly name: ResponsesWireDialectName;
  /**
   * Wire encoding for inline `input_audio.data`:
   * - `'raw_base64'`: standard OpenAI Responses API (no `data:` URI prefix)
   * - `'data_uri'`: `data:<mime>;base64,...` endpoints
   */
  readonly inlineAudioEncoding: ResponsesInlineAudioEncoding;
  /**
   * Audio format tokens accepted on `input_audio.format` (validated on inline
   * audio and, when `supportsFileAudio` is true, on `fileData` audio parts).
   */
  readonly inlineAudioFormats: ReadonlySet<string>;
  /**
   * Whether `fileData` audio references may be serialized as `input_audio`
   * (`audio_url` or `data:` URI).
   */
  readonly supportsFileAudio: boolean;
  /**
   * Whether inline and `fileData` video parts may be serialized as
   * `input_video`.
   */
  readonly supportsInputVideo: boolean;
  /**
   * Whether unsigned plaintext reasoning items (`{ id, plaintext: true }`) may
   * be replayed directly as `type: 'reasoning'` items instead of degrading to
   * a plain assistant message.
   */
  readonly supportsPlaintextReasoningReplay: boolean;
  /**
   * Whether `tool_choice: 'required'` must be downgraded to `'auto'` when
   * reasoning is active for Qwen-family wire models.
   */
  readonly downgradeRequiredToolChoiceOnReasoning: boolean;
  /**
   * Whether the endpoint resolves `oss://` media URIs via a request header.
   */
  readonly supportsOssResourceResolveHeader: boolean;
}

const OPENAI_INLINE_AUDIO_FORMATS: ReadonlySet<string> = new Set([
  'wav',
  'mp3',
]);

/**
 * Strict OpenAI Responses API dialect (`api.openai.com` and default for
 * unknown/generic Responses endpoints).
 */
export const OPENAI_RESPONSES_DIALECT: ResponsesWireDialect = Object.freeze({
  name: 'openai',
  inlineAudioEncoding: 'raw_base64',
  inlineAudioFormats: OPENAI_INLINE_AUDIO_FORMATS,
  supportsFileAudio: false,
  supportsInputVideo: false,
  supportsPlaintextReasoningReplay: false,
  downgradeRequiredToolChoiceOnReasoning: false,
  supportsOssResourceResolveHeader: false,
});

export function resolveResponsesWireDialect(
  _baseUrl?: string,
): ResponsesWireDialect {
  return OPENAI_RESPONSES_DIALECT;
}
