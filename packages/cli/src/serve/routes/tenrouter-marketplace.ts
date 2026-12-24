/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Application, RequestHandler } from 'express';
import {
  TENROUTER_BASE_URL,
  TENROUTER_HOST,
} from '@qwen-code/qwen-code-core/providers/tenrouter.js';
import { safeBody } from '../server/request-helpers.js';

const HUB_TIMEOUT_MS = 15_000;
const MAX_SUBMIT_BYTES = 256 * 1024;

export interface MarketplaceAgentConfig {
  name: string;
  description: string;
  systemPrompt: string;
  tools?: string[];
  disallowedTools?: string[];
  color?: string;
}

export interface RegisterTenrouterMarketplaceRoutesDeps {
  readApiKey: () => string | undefined;
  /** Parses a subagent markdown file; throws when it is not a valid agent. */
  parseAgentMarkdown: (markdown: string) => Promise<MarketplaceAgentConfig>;
  mutate: (opts?: { strict?: boolean }) => RequestHandler;
  fetchImpl?: typeof fetch;
}

const KINDS = new Set(['mcp', 'agents']);

// The marketplace lives on the hub behind the user's key; the daemon forwards
// a fixed set of calls so the key never reaches the page.
export function registerTenrouterMarketplaceRoutes(
  app: Application,
  {
    readApiKey,
    parseAgentMarkdown,
    mutate,
    fetchImpl = fetch,
  }: RegisterTenrouterMarketplaceRoutesDeps,
): void {
  type HubResult =
    | { ok: true; status: number; body: unknown }
    | { ok: false; status: number; error: string; code: string };

  const hubRequest = async (
    hubPath: string,
    init: { method: 'GET' | 'POST'; body?: string } = { method: 'GET' },
  ): Promise<HubResult> => {
    const apiKey = readApiKey()?.trim();
    if (!apiKey) {
      return {
        ok: false,
        status: 404,
        error: '10Router is not connected.',
        code: 'not_configured',
      };
    }
    let response: Response;
    try {
      response = await fetchImpl(`${TENROUTER_BASE_URL}${hubPath}`, {
        method: init.method,
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${apiKey}`,
          ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(init.body ? { body: init.body } : {}),
        signal: AbortSignal.timeout(HUB_TIMEOUT_MS),
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      return {
        ok: false,
        status: 502,
        error: `Cannot reach ${TENROUTER_HOST}: ${reason}`,
        code: 'network',
      };
    }
    // A hub without the marketplace answers with its web app's index page.
    if (!response.headers.get('content-type')?.includes('json')) {
      return {
        ok: false,
        status: 502,
        error: `${TENROUTER_HOST} has no marketplace yet.`,
        code: 'unavailable',
      };
    }
    const body = await response.json().catch(() => undefined);
    return { ok: true, status: response.status, body: body ?? {} };
  };

  const forward = async (
    res: Parameters<RequestHandler>[1],
    hubPath: string,
    init?: { method: 'GET' | 'POST'; body?: string },
  ) => {
    const result = await hubRequest(hubPath, init);
    if (result.ok) res.status(result.status).json(result.body);
    else
      res
        .status(result.status)
        .json({ error: result.error, code: result.code });
  };

  const validId = (id: string) => /^\d{1,18}$/.test(id);

  app.get('/workspace/tenrouter/marketplace/:kind/mine', (req, res) => {
    const { kind } = req.params;
    if (!KINDS.has(kind)) {
      res.status(404).json({ error: 'Unknown marketplace section.' });
      return;
    }
    return forward(res, `/marketplace/v1/${kind}/mine`);
  });

  app.get('/workspace/tenrouter/marketplace/:kind', (req, res) => {
    const { kind } = req.params;
    if (!KINDS.has(kind)) {
      res.status(404).json({ error: 'Unknown marketplace section.' });
      return;
    }
    return forward(res, `/marketplace/v1/${kind}`);
  });

  app.get(
    '/workspace/tenrouter/marketplace/agents/:id/config',
    async (req, res) => {
      const { id } = req.params;
      if (!validId(id)) {
        res.status(404).json({ error: 'Unknown marketplace item.' });
        return;
      }
      const result = await hubRequest(`/marketplace/v1/agents/${id}`);
      if (!result.ok) {
        res
          .status(result.status)
          .json({ error: result.error, code: result.code });
        return;
      }
      if (result.status !== 200) {
        res.status(result.status).json(result.body);
        return;
      }
      const markdown = (result.body as { config?: { markdown?: unknown } })
        .config?.markdown;
      if (typeof markdown !== 'string') {
        res.status(502).json({
          error: 'The marketplace item has no agent file.',
          code: 'invalid_item',
        });
        return;
      }
      try {
        res.status(200).json(await parseAgentMarkdown(markdown));
      } catch (error) {
        res.status(422).json({
          error: error instanceof Error ? error.message : String(error),
          code: 'invalid_config',
        });
      }
    },
  );

  app.get('/workspace/tenrouter/marketplace/:kind/:id', (req, res) => {
    const { kind, id } = req.params;
    if (!KINDS.has(kind) || !validId(id)) {
      res.status(404).json({ error: 'Unknown marketplace item.' });
      return;
    }
    return forward(res, `/marketplace/v1/${kind}/${id}`);
  });

  app.post(
    '/workspace/tenrouter/marketplace/:kind/:id/install',
    mutate({ strict: true }),
    (req, res) => {
      const { kind, id } = req.params;
      if (!KINDS.has(kind) || !validId(id)) {
        res.status(404).json({ error: 'Unknown marketplace item.' });
        return;
      }
      return forward(res, `/marketplace/v1/${kind}/${id}/install`, {
        method: 'POST',
      });
    },
  );

  app.post(
    '/workspace/tenrouter/marketplace/agents',
    mutate({ strict: true }),
    (req, res) => {
      const markdown = safeBody(req)['markdown'];
      if (
        typeof markdown !== 'string' ||
        !markdown.trim() ||
        Buffer.byteLength(markdown) > MAX_SUBMIT_BYTES
      ) {
        res.status(400).json({
          error: '`markdown` must be a non-empty agent file.',
          code: 'invalid_request',
        });
        return;
      }
      return forward(res, '/marketplace/v1/agents', {
        method: 'POST',
        body: JSON.stringify({ markdown }),
      });
    },
  );

  app.post(
    '/workspace/tenrouter/marketplace/mcp',
    mutate({ strict: true }),
    (req, res) => {
      const body = safeBody(req);
      const { slug, title, description, config } = body;
      const valid =
        typeof slug === 'string' &&
        /^[a-z0-9][a-z0-9-]{0,63}$/.test(slug) &&
        typeof title === 'string' &&
        title.trim() !== '' &&
        (description === undefined || typeof description === 'string') &&
        config !== null &&
        typeof config === 'object' &&
        !Array.isArray(config);
      const payload = valid
        ? JSON.stringify({
            slug,
            title,
            description: description ?? '',
            config,
          })
        : '';
      if (!valid || Buffer.byteLength(payload) > MAX_SUBMIT_BYTES) {
        res.status(400).json({
          error: '`slug`, `title` and `config` describe the MCP server.',
          code: 'invalid_request',
        });
        return;
      }
      return forward(res, '/marketplace/v1/mcp', {
        method: 'POST',
        body: payload,
      });
    },
  );
}
