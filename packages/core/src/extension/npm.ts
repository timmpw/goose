/**
 * @license
 * Copyright 2025 Qwen Team
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Check if a string looks like a scoped npm package.
 */
export function isScopedNpmPackage(source: string): boolean {
  return /^@[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+(@.+)?$/.test(source);
}

export function isNpmPackage(source: string): boolean {
  return (
    isScopedNpmPackage(source) ||
    /^[a-zA-Z0-9-][a-zA-Z0-9_.-]*(@[^/\\:@]+)?$/.test(source)
  );
}
