/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

// How a hub model id reads in the UI: a human name
// ("claude-opus-5-5[1m]" → "Opus 5.5 1M") and what it is good for, so the
// picker is not a column of raw ids. Unknown ids pass through unchanged.

export type ModelTier = 'capable' | 'efficient' | 'fast' | 'coding';

export interface ModelDisplay {
  label: string;
  /** What the model is for; null when the family is unknown. */
  tier: ModelTier | null;
  /** A `[1m]` long-context variant; its subtitle is the context window. */
  longContext: boolean;
}

const capitalize = (word: string) =>
  word.charAt(0).toUpperCase() + word.slice(1);
const suffixWords = (suffix: string) =>
  suffix.split('-').filter(Boolean).map(capitalize).join(' ');

const CLAUDE_TIER: Record<string, ModelTier> = {
  opus: 'capable',
  sonnet: 'efficient',
  haiku: 'fast',
};

/**
 * Strips the daemon's wrappers around a hub model id: the `[10Router] `
 * provider prefix on configured names and the `(authType)` selector suffix.
 */
export function bareModelId(value: string): string {
  return value
    .trim()
    .replace(/^\[[^\]]+\]\s+/, '')
    .replace(/\([^()]+\)$/, '');
}

// Order of the families in the picker: Claude, then GPT, then GLM.
const FAMILY_RANK: Array<[RegExp, number]> = [
  [/^claude-/i, 0],
  [/^(cx\/)?gpt-/i, 1],
  [/^glm-/i, 2],
];

function familyRank(value: string): number {
  const id = bareModelId(value);
  return FAMILY_RANK.find(([pattern]) => pattern.test(id))?.[1] ?? 3;
}

/** Stable-sorts hub models by family; ids of one family keep their order. */
export function sortByModelFamily<T extends { id: string }>(models: T[]): T[] {
  return [...models].sort((a, b) => familyRank(a.id) - familyRank(b.id));
}

export function describeModel(value: string): ModelDisplay {
  const bare = bareModelId(value);
  // `cx/` marks the hub's Codex-tuned GPT routes.
  const codex = /^cx\//i.test(bare);
  const id = codex ? bare.slice(3) : bare;
  const longContext = /\[1m\]$/i.test(id);
  // Drop a context tag ([1m]) and a dated snapshot suffix (-20251001).
  const base = id
    .replace(/\[[^\]]*\]$/, '')
    .replace(/-\d{8}$/, '')
    .toLowerCase();

  let label: string;
  let tier: ModelTier | null = null;
  let match: RegExpExecArray | null;

  if ((match = /^claude-(opus|sonnet|haiku)-(\d+(?:-\d+)*)$/.exec(base))) {
    label = `${capitalize(match[1])} ${match[2].replace(/-/g, '.')}`;
    tier = CLAUDE_TIER[match[1]];
  } else if (
    (match = /^claude-(\d+(?:-\d+)*)-(opus|sonnet|haiku)$/.exec(base))
  ) {
    label = `${capitalize(match[2])} ${match[1].replace(/-/g, '.')}`;
    tier = CLAUDE_TIER[match[2]];
  } else if ((match = /^glm-(\d+(?:\.\d+)*[a-z]?)(?:-(.+))?$/.exec(base))) {
    label = `GLM ${match[1]}${match[2] ? ` ${suffixWords(match[2])}` : ''}`;
    if (!match[2]) tier = 'capable';
    else if (/flash|air/.test(match[2])) tier = 'efficient';
  } else if ((match = /^gpt-(\d+(?:\.\d+)*)(?:-(.+))?$/.exec(base))) {
    label = `GPT-${match[1]}${match[2] ? ` ${suffixWords(match[2])}` : ''}${codex ? ' Codex' : ''}`;
    if (codex) tier = 'coding';
    else if (!match[2]) tier = 'capable';
    else if (/codex/.test(match[2])) tier = 'coding';
    else if (/mini|nano/.test(match[2])) tier = 'fast';
  } else {
    return { label: bare, tier: null, longContext: false };
  }

  return { label: longContext ? `${label} 1M` : label, tier, longContext };
}

export type ModelSubtitleKey =
  | 'tenrouter.model.tier.capable'
  | 'tenrouter.model.tier.efficient'
  | 'tenrouter.model.tier.fast'
  | 'tenrouter.model.tier.coding'
  | 'tenrouter.model.longContext';

/** The i18n key of the one-line subtitle under a model's name, if any. */
export function modelSubtitleKey(value: string): ModelSubtitleKey | null {
  const { tier, longContext } = describeModel(value);
  if (longContext) return 'tenrouter.model.longContext';
  return tier ? `tenrouter.model.tier.${tier}` : null;
}
