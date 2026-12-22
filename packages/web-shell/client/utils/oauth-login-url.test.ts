/**
 * @license
 * Copyright 2026 Qwen Team
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import {
  buildOAuthLoginUrlForHref,
  getOAuthReturnTo,
  parsePublicOAuthProviders,
} from './oauth-login-url.js';

describe('oauth-login-url helpers', () => {
  it('parses github, oidc, and future valid slug provider types while rejecting malformed entries', () => {
    const parsed = parsePublicOAuthProviders([
      { id: 'github', type: 'github', label: 'GitHub' },
      { id: 'corp', type: 'oidc', label: 'Corp SSO' },
      { id: 'sso_prod', type: 'future-sso', label: 'Future SSO' },
      { id: '../evil', type: 'github', label: 'Bad ID' },
      { id: 'upper', type: 'GitHub', label: 'Uppercase Type' },
      { id: 'spaces', type: 'bad type', label: 'Space Type' },
      { type: 'github', label: 'No ID' },
      { id: 'github', label: 'No Type' },
      { id: 123, type: 'github', label: 'Numeric ID' },
      { id: 'github', type: 123, label: 'Numeric Type' },
      { id: 'empty-label', type: 'github', label: '   ' },
      { id: 'missing-label', type: 'github' },
      null,
      'not-an-object',
    ]);

    expect(parsed).toEqual([
      { id: 'github', type: 'github', label: 'GitHub' },
      { id: 'corp', type: 'oidc', label: 'Corp SSO' },
      { id: 'sso_prod', type: 'future-sso', label: 'Future SSO' },
    ]);
    expect(parsePublicOAuthProviders(null)).toEqual([]);
    expect(parsePublicOAuthProviders({})).toEqual([]);
  });

  it('scrubs oauth_error and builds login URL for github', () => {
    expect(
      getOAuthReturnTo(
        'https://daemon.example.com/session/s1?tab=diff&oauth_error=not_authorized',
      ),
    ).toBe('/session/s1?tab=diff');
    expect(
      buildOAuthLoginUrlForHref(
        'https://daemon.example.com/',
        'github',
        'https://daemon.example.com/session/s1?oauth_error=access_denied',
      ),
    ).toBe(
      'https://daemon.example.com/auth/oauth/login/github?returnTo=%2Fsession%2Fs1',
    );
  });
});
