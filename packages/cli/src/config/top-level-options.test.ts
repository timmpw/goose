/**
 * @license
 * Copyright 2026 Qwen Team
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import {
  APPROVAL_MODE_INFO,
  APPROVAL_MODES,
} from '@qwen-code/qwen-code-core/config/approval-mode.js';
import { DEFAULT_COMMAND_OPTIONS } from './top-level-options.js';

// top-level-options.ts imports core's leaf approval-mode module
// directly so the bootstrap entry stays off the core barrel without duplicating
// enum values or descriptions. Pin the resulting option choices, descriptions,
// and display ordering here.
describe('shared option definitions stay in sync with core', () => {
  it('uses core ApprovalMode values in the --approval-mode choices', () => {
    expect(DEFAULT_COMMAND_OPTIONS['approval-mode'].choices).toEqual(
      APPROVAL_MODES,
    );
  });

  it('uses core approval-mode descriptions in the --approval-mode help', () => {
    const expected = `Set the approval mode: ${APPROVAL_MODES.map(
      (mode) => `${mode} (${APPROVAL_MODE_INFO[mode].description})`,
    ).join(', ')}`;

    expect(DEFAULT_COMMAND_OPTIONS['approval-mode'].description).toBe(expected);
  });
});
