/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import { getTranslator } from '../i18n';
import { getModelDisplayName } from '../utils/modelDisplay';
import {
  bareModelId,
  describeModel,
  modelSubtitleKey,
  sortByModelFamily,
} from './modelDisplay';

describe('describeModel', () => {
  it.each([
    ['claude-opus-5-5', 'Opus 5.5', 'capable'],
    ['claude-sonnet-4-5-20250929', 'Sonnet 4.5', 'efficient'],
    ['claude-3-5-haiku', 'Haiku 3.5', 'fast'],
    ['glm-4.6', 'GLM 4.6', 'capable'],
    ['glm-4.5-air', 'GLM 4.5 Air', 'efficient'],
    ['gpt-5', 'GPT-5', 'capable'],
    ['gpt-5-codex', 'GPT-5 Codex', 'coding'],
    ['gpt-5-mini', 'GPT-5 Mini', 'fast'],
  ])('reads %s as %s', (id, label, tier) => {
    expect(describeModel(id)).toEqual({ label, tier, longContext: false });
  });

  it('marks [1m] variants as long-context twins', () => {
    expect(describeModel('claude-opus-5-5[1m]')).toEqual({
      label: 'Opus 5.5 1M',
      tier: 'capable',
      longContext: true,
    });
    expect(modelSubtitleKey('claude-opus-5-5[1m]')).toBe(
      'tenrouter.model.longContext',
    );
  });

  it('strips the daemon selector suffix and the provider name prefix', () => {
    expect(bareModelId('claude-opus-5-5(anthropic)')).toBe('claude-opus-5-5');
    expect(bareModelId('[10Router] glm-4.6')).toBe('glm-4.6');
    expect(getModelDisplayName('claude-haiku-4-5(anthropic)')).toBe(
      'Haiku 4.5',
    );
    expect(getModelDisplayName('[10Router] gpt-5-codex')).toBe('GPT-5 Codex');
  });

  it('passes unknown ids through without a subtitle', () => {
    expect(describeModel('deepseek-v3(openai)')).toEqual({
      label: 'deepseek-v3',
      tier: null,
      longContext: false,
    });
    expect(modelSubtitleKey('deepseek-v3')).toBeNull();
  });

  it('has an English and a Russian subtitle for every tier', () => {
    const en = getTranslator('en');
    const ru = getTranslator('ru');
    for (const id of [
      'claude-opus-5',
      'glm-4.5-air',
      'gpt-5-mini',
      'gpt-5-codex',
      'claude-opus-5[1m]',
    ]) {
      const key = modelSubtitleKey(id)!;
      expect(en(key)).not.toBe(key);
      expect(ru(key)).not.toBe(en(key));
    }
  });
});

describe('hub GPT and family order', () => {
  it('names Codex routes and marks them for coding', () => {
    expect(describeModel('cx/gpt-6.3-astra')).toEqual({
      label: 'GPT-6.3 Astra Codex',
      tier: 'coding',
      longContext: false,
    });
    expect(describeModel('[10Router] cx/gpt-6-sol[1m]').label).toBe(
      'GPT-6 Sol Codex 1M',
    );
  });

  it('lists Claude, then GPT, then GLM, keeping order within a family', () => {
    const ids = [
      'gpt-6-astra',
      'glm-5.3',
      'claude-sonnet-5',
      'cx/gpt-6.3-astra',
      'claude-opus-5',
      'other',
    ];
    expect(
      sortByModelFamily(ids.map((id) => ({ id }))).map((m) => m.id),
    ).toEqual([
      'claude-sonnet-5',
      'claude-opus-5',
      'gpt-6-astra',
      'cx/gpt-6.3-astra',
      'glm-5.3',
      'other',
    ]);
  });
});
