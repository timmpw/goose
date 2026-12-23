/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

import { plural, ruPlural } from '../utils/plural.js';

type MessageEntry =
  | string
  | ((vars?: Record<string, string | number>) => string);

export const TENROUTER_MESSAGES_EN: Record<string, MessageEntry> = {
  'tenrouter.model.tier.capable': 'Most capable, for complex tasks',
  'tenrouter.model.tier.efficient': 'Best for everyday tasks',
  'tenrouter.model.tier.fast': 'Fastest, for quick answers',
  'tenrouter.model.tier.coding': 'Tuned for agentic coding',
  'tenrouter.model.longContext': '1M context window',
  'tenrouter.error.title.rateLimit': 'Rate limit reached',
  'tenrouter.error.title.authentication': 'Authentication failed',
  'tenrouter.error.title.contextLength':
    'The conversation is too long for the model',
  'tenrouter.error.title.network': 'Network error',
  'tenrouter.error.title.server': 'Provider server error',
  'tenrouter.error.title.requestFailed': 'The provider rejected the request',
  'tenrouter.error.title.generic': 'Request failed',
  'tenrouter.error.retry': 'Retry',
  'tenrouter.error.copy': 'Copy details',
  'tenrouter.error.copied': 'Copied',
  'settings.category.History': 'Session history',
  'tenrouter.history.description':
    'All conversations in this workspace, newest first.',
  'tenrouter.history.search': 'Search conversations',
  'tenrouter.history.empty': 'No conversations yet.',
  'tenrouter.history.noMatch': (v) => `Nothing matches “${v?.query ?? ''}”.`,
  'tenrouter.history.loading': 'Loading conversations…',
  'tenrouter.history.loadFailed': 'Could not load conversations.',
  'tenrouter.history.retry': 'Try again',
  'tenrouter.history.untitled': 'Untitled conversation',
  'tenrouter.history.open': (v) => `Open ${v?.title ?? ''}`.trim(),
  'tenrouter.history.delete': (v) => `Delete ${v?.title ?? ''}`.trim(),
  'tenrouter.history.confirmDelete': 'Delete?',
  'tenrouter.history.deleteFailed': 'Could not delete the conversation.',
  'tenrouter.history.count': (v) => plural(v?.count, 'conversation'),
  'tenrouter.history.openOverview': 'Open session overview',
};

export const TENROUTER_MESSAGES_RU: Record<string, MessageEntry> = {
  'tenrouter.model.tier.capable': 'Самая мощная — для сложных задач',
  'tenrouter.model.tier.efficient': 'Оптимальная для повседневных задач',
  'tenrouter.model.tier.fast': 'Самая быстрая — для коротких ответов',
  'tenrouter.model.tier.coding': 'Заточена под агентную разработку',
  'tenrouter.model.longContext': 'Контекстное окно 1M',
  'tenrouter.error.title.rateLimit': 'Достигнут лимит запросов',
  'tenrouter.error.title.authentication': 'Ошибка авторизации',
  'tenrouter.error.title.contextLength': 'Диалог слишком длинный для модели',
  'tenrouter.error.title.network': 'Ошибка сети',
  'tenrouter.error.title.server': 'Ошибка сервера провайдера',
  'tenrouter.error.title.requestFailed': 'Провайдер отклонил запрос',
  'tenrouter.error.title.generic': 'Запрос не выполнен',
  'tenrouter.error.retry': 'Повторить',
  'tenrouter.error.copy': 'Скопировать',
  'tenrouter.error.copied': 'Скопировано',
  'settings.category.History': 'История сессий',
  'tenrouter.history.description':
    'Все разговоры в этой рабочей области, сначала новые.',
  'tenrouter.history.search': 'Поиск по разговорам',
  'tenrouter.history.empty': 'Разговоров пока нет.',
  'tenrouter.history.noMatch': (v) =>
    `По запросу «${v?.query ?? ''}» ничего не найдено.`,
  'tenrouter.history.loading': 'Загрузка разговоров…',
  'tenrouter.history.loadFailed': 'Не удалось загрузить разговоры.',
  'tenrouter.history.retry': 'Повторить',
  'tenrouter.history.untitled': 'Разговор без названия',
  'tenrouter.history.open': (v) => `Открыть ${v?.title ?? ''}`.trim(),
  'tenrouter.history.delete': (v) => `Удалить ${v?.title ?? ''}`.trim(),
  'tenrouter.history.confirmDelete': 'Удалить?',
  'tenrouter.history.deleteFailed': 'Не удалось удалить разговор.',
  'tenrouter.history.count': (v) =>
    `${v?.count ?? 0} ${ruPlural(v?.count, 'разговор', 'разговора', 'разговоров')}`,
  'tenrouter.history.openOverview': 'Открыть обзор сессий',
};
