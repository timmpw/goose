/**
 * @license
 * Copyright 2026 Qwen Team
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import {
  resolveGenAiOperationName,
  resolveGenAiOutputType,
  resolveGenAiProviderName,
} from './gen-ai-provider.js';

describe('GenAI provider resolution', () => {
  it.each([
    ['openai', 'openai'],
    ['anthropic', 'anthropic'],
    ['gemini', 'gcp.gemini'],
    ['vertex-ai', 'gcp.vertex_ai'],
  ] as const)('resolves the provider by protocol: %s', (authType, name) => {
    expect(resolveGenAiProviderName({ authType })).toBe(name);
  });
});

describe('GenAI operation and output type resolution', () => {
  it.each([
    ['openai', 'chat'],
    ['anthropic', 'chat'],
    ['gemini', 'generate_content'],
    ['vertex-ai', 'generate_content'],
  ] as const)('maps %s to %s', (authType, operation) => {
    expect(resolveGenAiOperationName(authType)).toBe(operation);
  });

  it.each([
    ['application/json', 'json'],
    ['application/problem+json; charset=utf-8', 'json'],
    ['text/plain', 'text'],
    ['image/png', 'image'],
    ['audio/wav', 'speech'],
  ] as const)('maps explicit MIME %s to %s', (responseMimeType, outputType) => {
    expect(resolveGenAiOutputType('gemini', { responseMimeType })).toBe(
      outputType,
    );
  });

  it.each([
    ['TEXT', 'text'],
    ['IMAGE', 'image'],
    ['AUDIO', 'speech'],
  ] as const)('maps one response modality %s to %s', (modality, outputType) => {
    expect(
      resolveGenAiOutputType('vertex-ai', {
        responseMimeType: 'application/octet-stream',
        responseModalities: [modality],
      }),
    ).toBe(outputType);
  });

  it('omits ambiguous, video, unknown, and non-Google output types', () => {
    expect(
      resolveGenAiOutputType('gemini', {
        responseModalities: ['TEXT', 'IMAGE'],
      }),
    ).toBeUndefined();
    expect(
      resolveGenAiOutputType('gemini', { responseModalities: ['VIDEO'] }),
    ).toBeUndefined();
    expect(resolveGenAiOutputType('gemini', undefined)).toBeUndefined();
    expect(
      resolveGenAiOutputType('openai', {
        responseMimeType: 'application/json',
      }),
    ).toBeUndefined();
  });
});
