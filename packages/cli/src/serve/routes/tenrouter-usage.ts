/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Application } from 'express';
import { fetchTenrouterUsage } from '@qwen-code/qwen-code-core/providers/tenrouter.js';

export interface RegisterTenrouterUsageRoutesDeps {
  readApiKey: () => string | undefined;
  fetchUsage?: typeof fetchTenrouterUsage;
}

// The daemon asks the hub on the browser's behalf so the stored key never
// reaches the page.
export function registerTenrouterUsageRoutes(
  app: Application,
  {
    readApiKey,
    fetchUsage = fetchTenrouterUsage,
  }: RegisterTenrouterUsageRoutesDeps,
): void {
  app.get('/workspace/tenrouter/usage', async (_req, res) => {
    const apiKey = readApiKey()?.trim();
    if (!apiKey) {
      res
        .status(404)
        .json({ error: '10Router is not connected.', code: 'not_configured' });
      return;
    }
    const result = await fetchUsage(apiKey);
    if (result.ok) {
      res.status(200).json(result.usage);
      return;
    }
    res
      .status(result.kind === 'invalid' ? 401 : 502)
      .json({ error: result.message, code: result.kind });
  });
}
