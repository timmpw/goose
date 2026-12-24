/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

import express, { type RequestHandler } from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { registerTenrouterMarketplaceRoutes } from './tenrouter-marketplace.js';

const KEY = '10r_secretsecretsecret';
const pass: RequestHandler = (_req, _res, next) => next();

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function app(
  fetchImpl: ReturnType<typeof vi.fn>,
  readApiKey: () => string | undefined = () => KEY,
) {
  const server = express();
  server.use(express.json());
  registerTenrouterMarketplaceRoutes(server, {
    readApiKey,
    mutate: () => pass,
    parseAgentMarkdown: async (markdown) => {
      if (!markdown.startsWith('---')) throw new Error('no frontmatter');
      return {
        name: 'reviewer',
        description: 'Reviews',
        systemPrompt: 'Be strict',
      };
    },
    fetchImpl: fetchImpl as unknown as typeof fetch,
  });
  return server;
}

describe('10Router marketplace proxy', () => {
  it('lists a section with the stored key and never returns it', async () => {
    const fetchImpl = vi.fn(async () => json(200, { items: [{ id: 1 }] }));
    const res = await request(app(fetchImpl)).get(
      '/workspace/tenrouter/marketplace/mcp',
    );
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ items: [{ id: 1 }] });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe('https://10r.sokolov.io/marketplace/v1/mcp');
    expect((init.headers as Record<string, string>)['Authorization']).toBe(
      `Bearer ${KEY}`,
    );
    expect(JSON.stringify(res.body)).not.toContain(KEY);
  });

  it('forwards detail, install and the author queue', async () => {
    const fetchImpl = vi.fn(async () => json(200, {}));
    const server = app(fetchImpl);
    await request(server).get('/workspace/tenrouter/marketplace/agents/7');
    await request(server).post(
      '/workspace/tenrouter/marketplace/agents/7/install',
    );
    await request(server).get('/workspace/tenrouter/marketplace/agents/mine');
    expect(fetchImpl.mock.calls.map((call) => (call as unknown[])[0])).toEqual([
      'https://10r.sokolov.io/marketplace/v1/agents/7',
      'https://10r.sokolov.io/marketplace/v1/agents/7/install',
      'https://10r.sokolov.io/marketplace/v1/agents/mine',
    ]);
  });

  it('submits an agent and passes the hub status through', async () => {
    const fetchImpl = vi.fn(async () => json(201, { status: 'pending' }));
    const res = await request(app(fetchImpl))
      .post('/workspace/tenrouter/marketplace/agents')
      .send({ markdown: '---\nname: a\ndescription: b\n---\nhi' });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ status: 'pending' });
    const [, init] = fetchImpl.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(JSON.parse(String(init.body))).toEqual({
      markdown: '---\nname: a\ndescription: b\n---\nhi',
    });
  });

  it('submits an MCP server and lists the MCP author queue', async () => {
    const fetchImpl = vi.fn(async () => json(201, { status: 'pending' }));
    const server = app(fetchImpl);
    const config = {
      transport: 'http',
      url: 'https://example.com/mcp',
      headers: { Authorization: 'Bearer ${AUTHORIZATION}' },
      env: [
        {
          name: 'AUTHORIZATION',
          description: '',
          required: true,
          secret: true,
        },
      ],
    };
    const res = await request(server)
      .post('/workspace/tenrouter/marketplace/mcp')
      .send({ slug: 'search', title: 'Search', description: 'Web', config });
    expect(res.status).toBe(201);
    await request(server).get('/workspace/tenrouter/marketplace/mcp/mine');
    const calls = fetchImpl.mock.calls as unknown as Array<
      [string, RequestInit]
    >;
    expect(calls.map(([url]) => url)).toEqual([
      'https://10r.sokolov.io/marketplace/v1/mcp',
      'https://10r.sokolov.io/marketplace/v1/mcp/mine',
    ]);
    expect(JSON.parse(String(calls[0][1].body))).toEqual({
      slug: 'search',
      title: 'Search',
      description: 'Web',
      config,
    });
  });

  it('rejects an MCP submission without a slug, title or config', async () => {
    const fetchImpl = vi.fn();
    const server = app(fetchImpl);
    for (const body of [
      { slug: 'Bad Slug', title: 'A', config: {} },
      { slug: 'a', title: ' ', config: {} },
      { slug: 'a', title: 'A', config: [] },
    ]) {
      const res = await request(server)
        .post('/workspace/tenrouter/marketplace/mcp')
        .send(body);
      expect(res.status).toBe(400);
    }
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('rejects unknown sections, bad ids and empty submissions locally', async () => {
    const fetchImpl = vi.fn();
    const server = app(fetchImpl);
    expect(
      (await request(server).get('/workspace/tenrouter/marketplace/recipes'))
        .status,
    ).toBe(404);
    expect(
      (await request(server).get('/workspace/tenrouter/marketplace/mcp/x'))
        .status,
    ).toBe(404);
    expect(
      (
        await request(server)
          .post('/workspace/tenrouter/marketplace/agents')
          .send({ markdown: ' ' })
      ).status,
    ).toBe(400);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('reports a missing key and a hub without the marketplace', async () => {
    expect(
      (
        await request(app(vi.fn(), () => undefined)).get(
          '/workspace/tenrouter/marketplace/mcp',
        )
      ).body.code,
    ).toBe('not_configured');
    const html = vi.fn(
      async () =>
        new Response('<!doctype html>', {
          status: 200,
          headers: { 'content-type': 'text/html' },
        }),
    );
    const res = await request(app(html)).get(
      '/workspace/tenrouter/marketplace/mcp',
    );
    expect(res.status).toBe(502);
    expect(res.body.code).toBe('unavailable');
  });

  it('parses an agent item for a local install', async () => {
    const fetchImpl = vi.fn(async () =>
      json(200, { id: 3, config: { markdown: '---\nname: reviewer\n---\n' } }),
    );
    const res = await request(app(fetchImpl)).get(
      '/workspace/tenrouter/marketplace/agents/3/config',
    );
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      name: 'reviewer',
      description: 'Reviews',
      systemPrompt: 'Be strict',
    });
    const bad = vi.fn(async () => json(200, { config: { markdown: 'oops' } }));
    const invalid = await request(app(bad)).get(
      '/workspace/tenrouter/marketplace/agents/3/config',
    );
    expect(invalid.status).toBe(422);
  });
});
