/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

export const TENROUTER_BASE_URL = 'https://10r.sokolov.io';
export const TENROUTER_HOST = new URL(TENROUTER_BASE_URL).host;
export const TENROUTER_ENV_KEY = 'TENROUTER_API_KEY';
export const TENROUTER_PROVIDER_ID = 'tenrouter';
export const TENROUTER_GPT_PROVIDER_ID = 'tenrouter-gpt';
export const TENROUTER_OPENAI_BASE_URL = `${TENROUTER_BASE_URL}/v1`;
export const TENROUTER_API_KEY_PATTERN = /^10r_[A-Za-z0-9_-]{16,}$/;

const VALIDATE_TIMEOUT_MS = 15_000;

export function isTenrouterApiKeyFormat(key: string): boolean {
  return TENROUTER_API_KEY_PATTERN.test(key.trim());
}

function versionSegments(rest: string): number[] {
  return rest
    .split(/[-.]/)
    .filter((part) => /^\d+$/.test(part))
    .map(Number);
}

function compareVersions(a: string, b: string, prefix: string): number {
  const sa = versionSegments(a.slice(prefix.length));
  const sb = versionSegments(b.slice(prefix.length));
  const length = Math.max(sa.length, sb.length);
  for (let i = 0; i < length; i++) {
    const x = sa[i];
    const y = sb[i];
    if (x === undefined && y === undefined) break;
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    // A date stamp is not a minor version: claude-sonnet-4-20250514 is older
    // than claude-sonnet-4-5, even though 20250514 > 5.
    const xDate = x >= 10_000_000;
    const yDate = y >= 10_000_000;
    if (xDate !== yDate) return xDate ? -1 : 1;
    if (x !== y) return x - y;
  }
  return a.localeCompare(b);
}

function newest(ids: string[], prefix: string): string | undefined {
  return [...ids].sort((a, b) => compareVersions(b, a, prefix))[0];
}

/**
 * Default model for a fresh 10Router install: the newest Claude Sonnet,
 * else the newest GLM (non-flash), else the first listed id.
 */
export function pickDefaultModel(ids: string[]): string | undefined {
  const sonnet = ids.filter(
    (id) => id.startsWith('claude-sonnet-') && !id.includes('['),
  );
  if (sonnet.length > 0) return newest(sonnet, 'claude-sonnet-');

  const glmVersioned = ids.filter(
    (id) => /^glm-\d/.test(id) && !id.includes('flash'),
  );
  if (glmVersioned.length > 0) return newest(glmVersioned, 'glm-');

  const glmAny = ids.find(
    (id) => id.startsWith('glm') && !id.includes('flash'),
  );
  if (glmAny) return glmAny;

  return ids[0];
}

export type TenrouterKeyValidationResult =
  | {
      ok: true;
      /** Ids served over the Anthropic Messages API: Claude and GLM. */
      models: string[];
      /** GPT ids served over the OpenAI Responses API. */
      openaiModels: string[];
      defaultModel?: string;
    }
  | {
      ok: false;
      kind: 'invalid' | 'network' | 'server';
      status?: number;
      message: string;
    };

export interface ValidateTenrouterKeyOptions {
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
}

interface CatalogRow {
  id: string;
  protocol?: string;
}

function readCatalogRows(body: unknown): CatalogRow[] | undefined {
  if (!body || typeof body !== 'object') return undefined;
  const data = (body as { data?: unknown }).data;
  if (!Array.isArray(data)) return undefined;
  return data.flatMap((entry) => {
    if (!entry || typeof entry !== 'object') return [];
    const { id, protocol } = entry as { id?: unknown; protocol?: unknown };
    if (typeof id !== 'string' || id.length === 0) return [];
    return [{ id, ...(typeof protocol === 'string' ? { protocol } : {}) }];
  });
}

// The hub's OpenAI integration also lists free third-party routes (oc/,
// mmf/), a Claude alias and service routes (reserve, review); the client
// offers only the GPT models themselves.
function isClientGptModel(id: string): boolean {
  return /^(cx\/)?gpt-\d/.test(id) && !/-review(\[|$)/.test(id);
}

type CatalogFetch =
  | { ok: true; status: number; rows: CatalogRow[] }
  | Extract<TenrouterKeyValidationResult, { ok: false }>;

async function fetchCatalog(
  url: string,
  apiKey: string,
  fetchImpl: typeof fetch,
  signal: AbortSignal,
): Promise<CatalogFetch> {
  let response: Response;
  try {
    response = await fetchImpl(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${apiKey}`,
        'anthropic-version': '2023-06-01',
      },
      signal,
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      kind: 'network',
      message: `Cannot reach ${TENROUTER_HOST}: ${reason}`,
    };
  }
  if (response.status === 401 || response.status === 403) {
    return {
      ok: false,
      kind: 'invalid',
      status: response.status,
      message: '10Router rejected this API key.',
    };
  }
  if (!response.ok) {
    return {
      ok: false,
      kind: 'server',
      status: response.status,
      message: `10Router returned HTTP ${response.status}.`,
    };
  }
  // A hub without the route answers with its web app's index page.
  if (!response.headers.get('content-type')?.includes('json')) {
    return {
      ok: false,
      kind: 'server',
      status: 404,
      message: '10Router has no model catalog at this address.',
    };
  }
  let rows: CatalogRow[] | undefined;
  try {
    rows = readCatalogRows(await response.json());
  } catch {
    rows = undefined;
  }
  if (!rows) {
    return {
      ok: false,
      kind: 'server',
      status: response.status,
      message: '10Router returned an unreadable model list.',
    };
  }
  return { ok: true, status: response.status, rows };
}

/**
 * Checks a key and lists its models. The hub's client catalog
 * (/client/v1/models) carries real GLM ids and the GPT models with their
 * protocol; a hub without it (404, or its HTML index page) falls back to
 * the Claude Code catalog, which has neither.
 */
export async function validateTenrouterKey(
  key: string,
  options: ValidateTenrouterKeyOptions = {},
): Promise<TenrouterKeyValidationResult> {
  const apiKey = key.trim();
  if (!isTenrouterApiKeyFormat(apiKey)) {
    return {
      ok: false,
      kind: 'invalid',
      message: '10Router API keys start with "10r_".',
    };
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const timeout = AbortSignal.timeout(VALIDATE_TIMEOUT_MS);
  const signal = options.signal
    ? AbortSignal.any([options.signal, timeout])
    : timeout;

  let catalog = await fetchCatalog(
    `${TENROUTER_BASE_URL}/client/v1/models`,
    apiKey,
    fetchImpl,
    signal,
  );
  if (!catalog.ok && catalog.status === 404) {
    catalog = await fetchCatalog(
      `${TENROUTER_BASE_URL}/v1/models?limit=1000`,
      apiKey,
      fetchImpl,
      signal,
    );
  }
  if (!catalog.ok) return catalog;

  const models: string[] = [];
  const openaiModels: string[] = [];
  for (const row of catalog.rows) {
    if (row.protocol !== 'openai-responses') models.push(row.id);
    else if (isClientGptModel(row.id)) openaiModels.push(row.id);
  }
  const defaultModel = pickDefaultModel(models);
  return defaultModel
    ? { ok: true, models, openaiModels, defaultModel }
    : { ok: true, models, openaiModels };
}

export interface TenrouterUsageWindow {
  key: string;
  label: string;
  utilization_percent: number;
  resets_at?: string;
}

export interface TenrouterUsagePlatform {
  platform: string;
  multiplier: number;
  claimed: boolean;
  windows?: TenrouterUsageWindow[];
  slots: Array<{
    held: boolean;
    active: boolean;
    windows?: TenrouterUsageWindow[];
    free_percent?: number;
  }>;
  tokens?: { spent: number; limit: number };
}

export interface TenrouterUsage {
  key_name: string;
  spent_today_usd: number;
  requests: number;
  in: number;
  out: number;
  tz: string;
  platforms: TenrouterUsagePlatform[];
}

export type TenrouterUsageResult =
  | { ok: true; usage: TenrouterUsage }
  | {
      ok: false;
      kind: 'invalid' | 'network' | 'server';
      message: string;
    };

export async function fetchTenrouterUsage(
  key: string,
  options: ValidateTenrouterKeyOptions = {},
): Promise<TenrouterUsageResult> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeout = AbortSignal.timeout(VALIDATE_TIMEOUT_MS);
  const signal = options.signal
    ? AbortSignal.any([options.signal, timeout])
    : timeout;

  let response: Response;
  try {
    response = await fetchImpl(`${TENROUTER_BASE_URL}/public/key-today`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ token: key.trim() }),
      signal,
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      kind: 'network',
      message: `Cannot reach ${TENROUTER_HOST}: ${reason}`,
    };
  }
  if (response.status === 401 || response.status === 404) {
    return {
      ok: false,
      kind: 'invalid',
      message: '10Router rejected the key.',
    };
  }
  if (!response.ok) {
    return {
      ok: false,
      kind: 'server',
      message: `${TENROUTER_HOST} answered ${response.status}.`,
    };
  }
  const body = (await response.json().catch(() => undefined)) as
    | Partial<TenrouterUsage>
    | undefined;
  if (!body || !Array.isArray(body.platforms)) {
    return {
      ok: false,
      kind: 'server',
      message: `${TENROUTER_HOST} returned an unexpected usage response.`,
    };
  }
  return { ok: true, usage: body as TenrouterUsage };
}
