/**
 * @license
 * Copyright 2025 Qwen Team
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import { isScopedNpmPackage, isNpmPackage } from './npm.js';

describe('isScopedNpmPackage', () => {
  it.each([
    ['scoped package', '@ali/openclaw-tmcp-dingtalk'],
    ['scoped package with version', '@ali/openclaw-tmcp-dingtalk@1.2.0'],
    ['scoped package with dots', '@my.org/my.pkg'],
  ])('should return true for %s', (_, source) => {
    expect(isScopedNpmPackage(source)).toBe(true);
  });

  it.each([
    ['owner/repo format', 'owner/repo'],
    ['unscoped package', 'some-package'],
    ['git URL', 'https://github.com/owner/repo'],
    ['local path', '/path/to/extension'],
  ])('should return false for %s', (_, source) => {
    expect(isScopedNpmPackage(source)).toBe(false);
  });
});

describe('isNpmPackage', () => {
  it.each([
    'some-package',
    'some-package@1.2.0',
    'some-package@beta',
    '@scope/pkg',
    '@scope/pkg@latest',
  ])('accepts %s', (source) => expect(isNpmPackage(source)).toBe(true));
  it.each([
    '.',
    '..',
    '.hidden',
    '_private',
    './missing',
    '../missing',
    '/absolute/path',
    'C:\\missing',
    'owner/repo',
    'https://example.com/pkg',
    'git@github.com:owner/repo',
    'some package',
    'pkg@',
  ])('rejects %s', (source) => expect(isNpmPackage(source)).toBe(false));
});
