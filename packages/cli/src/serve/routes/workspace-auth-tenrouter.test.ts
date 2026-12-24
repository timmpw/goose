/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { registerWorkspaceAuthRoutes } from './workspace-auth.js';
import type { DeviceFlowRegistry } from '../auth/device-flow.js';

vi.mock('../workspace-route-runtime.js', () => ({
  sendGenerationClosedError: () => false,
}));

const KEY = '10r_abcdefghijklmnop1234';

function buildApp(
  overrides: Partial<Parameters<typeof registerWorkspaceAuthRoutes>[1]> = {},
) {
  const app = express();
  app.use(express.json());
  registerWorkspaceAuthRoutes(app, {
    mutate: () => (_req, _res, next) => next(),
    deviceFlowRegistry: {
      listPending: () => [],
    } as unknown as DeviceFlowRegistry,
    getSupportedDeviceFlowProviders: () => [],
    sendBridgeError: (res) => {
      res.status(500).json({ error: 'internal' });
    },
    boundWorkspace: '/workspace',
    allowPrivateAuthBaseUrl: false,
    ...overrides,
  });
  return app;
}

describe('10Router auth routes', () => {
  it('validates a key and returns the result without echoing it', async () => {
    const validate = vi.fn(async () => ({
      ok: true as const,
      models: ['claude-sonnet-4-5', 'glm-4.6'],
      openaiModels: ['gpt-6-astra'],
      defaultModel: 'claude-sonnet-4-5',
    }));
    const res = await request(buildApp({ validateTenrouterKey: validate }))
      .post('/workspace/auth/tenrouter/validate')
      .send({ apiKey: KEY });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      ok: true,
      models: ['claude-sonnet-4-5', 'glm-4.6'],
      openaiModels: ['gpt-6-astra'],
      defaultModel: 'claude-sonnet-4-5',
    });
    expect(validate).toHaveBeenCalledWith(KEY);
    expect(JSON.stringify(res.body)).not.toContain(KEY);
  });

  it('passes validation failures through with their kind', async () => {
    const res = await request(
      buildApp({
        validateTenrouterKey: async () => ({
          ok: false,
          kind: 'invalid',
          status: 401,
          message: '10Router rejected this API key.',
        }),
      }),
    )
      .post('/workspace/auth/tenrouter/validate')
      .send({ apiKey: KEY });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: false, kind: 'invalid', status: 401 });
  });

  it('rejects a missing key', async () => {
    const res = await request(buildApp())
      .post('/workspace/auth/tenrouter/validate')
      .send({});
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('invalid_request');
  });

  it('reports whether a 10Router key is configured', async () => {
    const res = await request(
      buildApp({ isTenrouterConfigured: () => true }),
    ).get('/workspace/auth/status');
    expect(res.status).toBe(200);
    expect(res.body.tenrouter).toEqual({ configured: true });
  });
});
