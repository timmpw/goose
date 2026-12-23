/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

export type ProviderErrorCategory =
  | 'rateLimit'
  | 'authentication'
  | 'contextLength'
  | 'network'
  | 'server'
  | 'requestFailed'
  | 'generic';

export interface ParsedProviderError {
  category: ProviderErrorCategory;
  detail: string;
  code?: string;
  requestId?: string;
}

// Checked in order: the context-length wording often arrives with a 400 and
// must not be reported as a plain rejected request.
const CATEGORY_PATTERNS: ReadonlyArray<[ProviderErrorCategory, RegExp]> = [
  [
    'contextLength',
    /context[ _-]?(?:length|window)|prompt is too long|too many tokens|maximum context/i,
  ],
  ['rateLimit', /\b429\b|rate[ _-]?limit|too many requests|quota/i],
  [
    'authentication',
    /\b40[13]\b|unauthori[sz]ed|forbidden|authentication|invalid (?:api[ _-]?)?key|api key/i,
  ],
  [
    'server',
    /\b5\d\d\b|overloaded|internal server error|bad gateway|service unavailable/i,
  ],
  [
    'network',
    /fetch failed|network|econn\w*|etimedout|enotfound|socket hang up|timed? ?out|terminated/i,
  ],
  ['requestFailed', /\b4\d\d\b|invalid_request|bad request/i],
];

const REQUEST_ID =
  /(?:request[ _-]?id|"request_id")["']?\s*[:=]\s*["']?([\w-]{6,})/i;
// Some upstreams wrap their payload as `[code][message][trace id]`.
const BRACKETED = /^\[([^\]]+)\]\[([\s\S]+)\]\[[^\]]+\]$/;
const API_ERROR_WRAPPER = /^\[API Error:\s*([\s\S]*)\]$/;

function extractJsonMessage(text: string): string | undefined {
  const start = text.indexOf('{');
  if (start === -1) return undefined;
  try {
    const parsed = JSON.parse(text.slice(start)) as {
      error?: { message?: unknown };
      message?: unknown;
    };
    const message = parsed.error?.message ?? parsed.message;
    return typeof message === 'string' && message.trim()
      ? message.trim()
      : undefined;
  } catch {
    return undefined;
  }
}

export function parseProviderError(
  text: string,
  errorKind?: string,
): ParsedProviderError {
  let detail = text.trim();
  const wrapped = API_ERROR_WRAPPER.exec(detail);
  if (wrapped) detail = wrapped[1].trim();

  const requestId = REQUEST_ID.exec(detail)?.[1];
  const category: ProviderErrorCategory =
    errorKind === 'model_stream_interrupted'
      ? 'network'
      : (CATEGORY_PATTERNS.find(([, pattern]) => pattern.test(detail))?.[0] ??
        'generic');

  let code: string | undefined;
  const bracketed = BRACKETED.exec(detail);
  if (bracketed) {
    code = bracketed[1].trim();
    detail = bracketed[2].trim();
  } else {
    detail = extractJsonMessage(detail) ?? detail;
  }

  return {
    category,
    detail,
    ...(code ? { code } : {}),
    ...(requestId ? { requestId } : {}),
  };
}
