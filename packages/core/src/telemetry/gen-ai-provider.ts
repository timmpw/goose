/**
 * @license
 * Copyright 2026 Qwen Team
 * SPDX-License-Identifier: Apache-2.0
 */

import type { AuthType } from '../utils/auth-type.js';

export type GenAiOperationName = 'chat' | 'generate_content';
export type GenAiOutputType = 'text' | 'json' | 'image' | 'speech';
export type GenAiAuthType = `${AuthType}`;

interface ProviderConfig {
  authType?: GenAiAuthType;
}

export function resolveGenAiProviderName(config: ProviderConfig): string {
  switch (config.authType) {
    case 'anthropic':
      return 'anthropic';
    case 'gemini':
      return 'gcp.gemini';
    case 'vertex-ai':
      return 'gcp.vertex_ai';
    default:
      return 'openai';
  }
}

export function resolveGenAiOperationName(
  authType: GenAiAuthType | undefined,
): GenAiOperationName {
  return authType === 'gemini' || authType === 'vertex-ai'
    ? 'generate_content'
    : 'chat';
}

export function resolveGenAiOutputType(
  authType: GenAiAuthType | undefined,
  config:
    | {
        responseMimeType?: string;
        responseModalities?: readonly unknown[];
      }
    | undefined,
): GenAiOutputType | undefined {
  if (authType !== 'gemini' && authType !== 'vertex-ai') return undefined;

  const mimeType = config?.responseMimeType
    ?.split(';', 1)[0]
    ?.trim()
    .toLowerCase();
  if (mimeType) {
    if (mimeType === 'application/json' || mimeType.endsWith('+json')) {
      return 'json';
    }
    if (mimeType.startsWith('text/')) return 'text';
    if (mimeType.startsWith('image/')) return 'image';
    if (mimeType.startsWith('audio/')) return 'speech';
  }

  const modalities = config?.responseModalities;
  if (modalities?.length !== 1) return undefined;
  switch (String(modalities[0]).toUpperCase()) {
    case 'TEXT':
      return 'text';
    case 'IMAGE':
      return 'image';
    case 'AUDIO':
      return 'speech';
    default:
      return undefined;
  }
}
