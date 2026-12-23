/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import { getTranslator } from '../i18n';
import {
  buildSettingsPageCategories,
  selectSettingsCategoryView,
} from '../components/messages/settings/settings-categories';

function build(hasSessionHistory: boolean, language: 'en' | 'ru' = 'en') {
  return buildSettingsPageCategories({
    settings: [],
    forScope: 'user',
    t: getTranslator(language),
    hasArrowKeyHistory: false,
    hasNotifications: false,
    hasAppearance: false,
    hasModelManagement: false,
    hasConnections: false,
    hasArchivedSessions: true,
    hasSessionHistory,
    hasWorkspaceDirectories: false,
    hasDesktopConversations: false,
    showInitialLoading: false,
    workspaceSettingsWritable: false,
  });
}

describe('Settings ▸ Session history category', () => {
  it('adds a History category before Archived when the host provides it', () => {
    const ids = build(true).map((category) => category.id);
    expect(ids).toContain('History');
    expect(ids.indexOf('History')).toBeLessThan(ids.indexOf('Archived'));
    expect(build(false).map((category) => category.id)).not.toContain(
      'History',
    );
  });

  it('labels the category in English and Russian and selects its view', () => {
    const history = build(true).find((category) => category.id === 'History')!;
    expect(history.label).toBe('Session history');
    expect(
      build(true, 'ru').find((category) => category.id === 'History')!.label,
    ).toBe('История сессий');
    const view = selectSettingsCategoryView(history, undefined, undefined);
    expect(view.showSessionHistory).toBe(true);
    expect(view.activeRows).toEqual([]);
  });
});
