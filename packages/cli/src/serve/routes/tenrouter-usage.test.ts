/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { registerTenrouterUsageRoutes } from './tenrouter-usage.js';

const usage = {
  key_name: 'laptop',
  spent_today_usd: 1.5,
  requests: 3,
  in: 10,
  out: 20,
  tz: 'Europe/Moscow',
  platforms: [{ platform: 'claude', multiplier: 1, claimed: true, slots: [] }],
};

function app(readApiKey: () => string | undefined, fetchUsage = vi.fn()) {
  const server = express();
  registerTenrouterUsageRoutes(server, { readApiKey, fetchUsage });
  return { server, fetchUsage };
}

describe('GET /workspace/tenrouter/usage', () => {
  it('returns the hub usage for the stored key without echoing it', async () => {
    const { server, fetchUsage } = app(
      () => '10r_secretsecretsecret',
      vi.fn().mockResolvedValue({ ok: true, usage }),
    );
    const res = await request(server).get('/workspace/tenrouter/usage');
    expect(res.status).toBe(200);
    expect(res.body).toEqual(usage);
    expect(JSON.stringify(res.body)).not.toContain('10r_secret');
    expect(fetchUsage).toHaveBeenCalledWith('10r_secretsecretsecret');
  });

  it('answers 404 when no key is stored', async () => {
    const { server, fetchUsage } = app(() => undefined);
    const res = await request(server).get('/workspace/tenrouter/usage');
    expect(res.status).toBe(404);
    expect(res.body.code).toBe('not_configured');
    expect(fetchUsage).not.toHaveBeenCalled();
  });

  it('maps hub failures to 401 and 502', async () => {
    const invalid = app(
      () => '10r_x',
      vi.fn().mockResolvedValue({ ok: false, kind: 'invalid', message: 'no' }),
    );
    expect(
      (await request(invalid.server).get('/workspace/tenrouter/usage')).status,
    ).toBe(401);
    const down = app(
      () => '10r_x',
      vi
        .fn()
        .mockResolvedValue({ ok: false, kind: 'network', message: 'down' }),
    );
    expect(
      (await request(down.server).get('/workspace/tenrouter/usage')).status,
    ).toBe(502);
  });
});
