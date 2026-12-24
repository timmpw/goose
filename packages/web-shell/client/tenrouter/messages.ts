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
  'tenrouter.update.readyTitle': (v) =>
    `10Router ${v?.version ?? ''} is ready to install`,
  'tenrouter.update.readyHint':
    'Restart now, or it installs when you quit 10Router.',
  'tenrouter.update.restart': 'Restart and update',
  'tenrouter.update.later': 'Later',
  'tenrouter.update.sectionTitle': 'Updates',
  'tenrouter.update.currentVersion': (v) => `Version ${v?.version ?? ''}`,
  'tenrouter.update.checkNow': 'Check for updates',
  'tenrouter.update.status.idle':
    'Updates are checked automatically every few hours.',
  'tenrouter.update.status.checking': 'Checking for updates…',
  'tenrouter.update.status.upToDate': '10Router is up to date.',
  'tenrouter.update.status.downloading': (v) =>
    `Downloading ${v?.version ?? ''}…`,
  'tenrouter.update.status.downloadingPercent': (v) =>
    `Downloading ${v?.version ?? ''}: ${v?.percent ?? 0}%`,
  'tenrouter.update.status.installing': (v) =>
    `Installing ${v?.version ?? ''}…`,
  'tenrouter.update.status.error': (v) => `Update failed: ${v?.message ?? ''}`,
  'tenrouter.onboarding.title': 'Welcome to 10Router',
  'tenrouter.onboarding.lead':
    'Your coding agent runs on the corporate AI hub. Connect it with a personal API key to start.',
  'tenrouter.onboarding.step1.title': 'Create a key in the hub',
  'tenrouter.onboarding.step1.body':
    'Sign in at 10r.sokolov.io, open Keys and press “Create key”. Copy the key that starts with 10r_.',
  'tenrouter.onboarding.step1.link': 'Open 10r.sokolov.io',
  'tenrouter.onboarding.step2.title': 'Paste the key here',
  'tenrouter.onboarding.openFailed':
    'Could not open the browser. Go to https://10r.sokolov.io manually.',
  'tenrouter.usage.title': 'Limits and usage',
  'tenrouter.usage.refresh': 'Refresh',
  'tenrouter.usage.loading': 'Loading…',
  'tenrouter.usage.summary': (v) =>
    `Key “${v?.key ?? ''}” · ${v?.requests ?? 0} requests today`,
  'tenrouter.usage.platform.claude': 'Claude',
  'tenrouter.usage.platform.openai': 'OpenAI (GPT)',
  'tenrouter.usage.platform.glm': 'GLM',
  'tenrouter.usage.tokens': (v) =>
    `Tokens ${v?.spent ?? 0} of ${v?.limit ?? 0}`,
  'tenrouter.usage.window': '5-hour window',
  'tenrouter.usage.resetsIn': (v) =>
    Number(v?.hours) > 0
      ? `Resets in ${v?.hours} h ${v?.minutes} min`
      : `Resets in ${v?.minutes} min`,
  'tenrouter.usage.noWindow': 'No limit data from the provider yet.',
  'tenrouter.usage.notUsedToday': 'Not used today.',
  'tenrouter.usage.error.notConfigured':
    'Connect a 10Router key to see limits.',
  'tenrouter.usage.error.invalid': '10Router rejected the key.',
  'tenrouter.usage.error.unavailable': 'Could not reach 10r.sokolov.io.',
  'tenrouter.marketplace.tab.installed': 'Installed',
  'tenrouter.marketplace.tab.marketplace': 'Marketplace',
  'tenrouter.marketplace.lead.mcp':
    'MCP servers approved for the company. Install one in a click; secrets stay on this computer.',
  'tenrouter.marketplace.lead.agents':
    'Agents shared by colleagues and approved by moderators.',
  'tenrouter.marketplace.loading': 'Loading the marketplace…',
  'tenrouter.marketplace.empty': 'Nothing here yet.',
  'tenrouter.marketplace.installs': (v) => `${v?.count ?? 0} installs`,
  'tenrouter.marketplace.install': 'Install',
  'tenrouter.marketplace.installing': 'Installing…',
  'tenrouter.marketplace.alreadyInstalled': 'Installed',
  'tenrouter.marketplace.installed': (v) => `“${v?.name ?? ''}” installed.`,
  'tenrouter.marketplace.installTitle': (v) => `Install ${v?.name ?? ''}`,
  'tenrouter.marketplace.envLead':
    'Fill in the values this server needs. They are saved only in your local settings.',
  'tenrouter.marketplace.noEnv': 'This server needs no settings.',
  'tenrouter.marketplace.submitTitle': 'Share your agent',
  'tenrouter.marketplace.submitLead':
    'Send one of your personal agents for moderation. It appears in the marketplace once approved.',
  'tenrouter.marketplace.submitPick': 'Choose an agent',
  'tenrouter.marketplace.submit': 'Send for moderation',
  'tenrouter.marketplace.submitted': 'Sent for moderation.',
  'tenrouter.marketplace.mcpSubmitTitle': 'Share your MCP server',
  'tenrouter.marketplace.mcpSubmitLead':
    'Open one of your MCP servers and press "Add to marketplace". After moderation it appears here for everyone.',
  'tenrouter.marketplace.mcpSubmitButton': 'Add to marketplace',
  'tenrouter.marketplace.mcpSubmitDialog': (v) =>
    `Add ${v?.name ?? ''} to the marketplace`,
  'tenrouter.marketplace.fieldTitle': 'Title',
  'tenrouter.marketplace.fieldDescription': 'Description',
  'tenrouter.marketplace.secretsTitle': 'Secrets',
  'tenrouter.marketplace.secretsLead':
    'Checked values are not sent: each person who installs the server enters their own. Unchecked values are shared as they are.',
  'tenrouter.marketplace.secretSource.env': (v) => `Variable ${v?.name ?? ''}`,
  'tenrouter.marketplace.secretSource.header': (v) => `Header ${v?.name ?? ''}`,
  'tenrouter.marketplace.secretSource.query': (v) =>
    `URL parameter ${v?.name ?? ''}`,
  'tenrouter.marketplace.noUserAgents':
    'You have no personal agents yet. Create one on the Installed tab.',
  'tenrouter.marketplace.status.pending': 'Under review',
  'tenrouter.marketplace.status.approved': 'Published',
  'tenrouter.marketplace.status.rejected': 'Rejected',
  'tenrouter.marketplace.error.not_configured':
    'Connect a 10Router key to use the marketplace.',
  'tenrouter.marketplace.error.unavailable':
    'The marketplace is not available on 10r.sokolov.io yet.',
  'tenrouter.marketplace.error.network': 'Could not reach 10r.sokolov.io.',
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
  'tenrouter.update.readyTitle': (v) =>
    `10Router ${v?.version ?? ''} готов к установке`,
  'tenrouter.update.readyHint':
    'Перезапустите сейчас или обновление установится при выходе из 10Router.',
  'tenrouter.update.restart': 'Перезапустить и обновить',
  'tenrouter.update.later': 'Позже',
  'tenrouter.update.sectionTitle': 'Обновления',
  'tenrouter.update.currentVersion': (v) => `Версия ${v?.version ?? ''}`,
  'tenrouter.update.checkNow': 'Проверить обновления',
  'tenrouter.update.status.idle':
    'Обновления проверяются автоматически раз в несколько часов.',
  'tenrouter.update.status.checking': 'Проверяем обновления…',
  'tenrouter.update.status.upToDate': 'Установлена последняя версия.',
  'tenrouter.update.status.downloading': (v) =>
    `Скачиваем ${v?.version ?? ''}…`,
  'tenrouter.update.status.downloadingPercent': (v) =>
    `Скачиваем ${v?.version ?? ''}: ${v?.percent ?? 0}%`,
  'tenrouter.update.status.installing': (v) =>
    `Устанавливаем ${v?.version ?? ''}…`,
  'tenrouter.update.status.error': (v) =>
    `Не удалось обновить: ${v?.message ?? ''}`,
  'tenrouter.onboarding.title': 'Добро пожаловать в 10Router',
  'tenrouter.onboarding.lead':
    'Агент работает через корпоративный ИИ-хаб. Чтобы начать, подключите его персональным API-ключом.',
  'tenrouter.onboarding.step1.title': 'Создайте ключ в хабе',
  'tenrouter.onboarding.step1.body':
    'Войдите на 10r.sokolov.io, откройте раздел «Ключи» и нажмите «Создать ключ». Скопируйте ключ, начинающийся с 10r_.',
  'tenrouter.onboarding.step1.link': 'Открыть 10r.sokolov.io',
  'tenrouter.onboarding.step2.title': 'Вставьте ключ сюда',
  'tenrouter.onboarding.openFailed':
    'Не удалось открыть браузер. Перейдите на https://10r.sokolov.io вручную.',
  'tenrouter.usage.title': 'Лимиты и расход',
  'tenrouter.usage.refresh': 'Обновить',
  'tenrouter.usage.loading': 'Загрузка…',
  'tenrouter.usage.summary': (v) =>
    `Ключ «${v?.key ?? ''}» · запросов сегодня: ${v?.requests ?? 0}`,
  'tenrouter.usage.platform.claude': 'Claude',
  'tenrouter.usage.platform.openai': 'OpenAI (GPT)',
  'tenrouter.usage.platform.glm': 'GLM',
  'tenrouter.usage.tokens': (v) =>
    `Токены: ${v?.spent ?? 0} из ${v?.limit ?? 0}`,
  'tenrouter.usage.window': '5-часовое окно',
  'tenrouter.usage.resetsIn': (v) =>
    Number(v?.hours) > 0
      ? `Сброс через ${v?.hours} ч ${v?.minutes} мин`
      : `Сброс через ${v?.minutes} мин`,
  'tenrouter.usage.noWindow': 'Провайдер пока не сообщил лимиты.',
  'tenrouter.usage.notUsedToday': 'Сегодня не использовался.',
  'tenrouter.usage.error.notConfigured':
    'Подключите ключ 10Router, чтобы видеть лимиты.',
  'tenrouter.usage.error.invalid': '10Router отклонил ключ.',
  'tenrouter.usage.error.unavailable': 'Не удалось связаться с 10r.sokolov.io.',
  'tenrouter.marketplace.tab.installed': 'Установленные',
  'tenrouter.marketplace.tab.marketplace': 'Маркетплейс',
  'tenrouter.marketplace.lead.mcp':
    'MCP-серверы, одобренные для компании. Установка в один клик, секреты остаются на этом компьютере.',
  'tenrouter.marketplace.lead.agents':
    'Агенты, которыми поделились коллеги и которые прошли модерацию.',
  'tenrouter.marketplace.loading': 'Загружаем маркетплейс…',
  'tenrouter.marketplace.empty': 'Здесь пока пусто.',
  'tenrouter.marketplace.installs': (v) => `Установок: ${v?.count ?? 0}`,
  'tenrouter.marketplace.install': 'Установить',
  'tenrouter.marketplace.installing': 'Устанавливаем…',
  'tenrouter.marketplace.alreadyInstalled': 'Установлен',
  'tenrouter.marketplace.installed': (v) => `«${v?.name ?? ''}» установлен.`,
  'tenrouter.marketplace.installTitle': (v) => `Установка: ${v?.name ?? ''}`,
  'tenrouter.marketplace.envLead':
    'Заполните значения, которые нужны серверу. Они сохраняются только в локальных настройках.',
  'tenrouter.marketplace.noEnv': 'Этому серверу не нужны настройки.',
  'tenrouter.marketplace.submitTitle': 'Поделиться агентом',
  'tenrouter.marketplace.submitLead':
    'Отправьте одного из своих личных агентов на модерацию. После одобрения он появится в маркетплейсе.',
  'tenrouter.marketplace.submitPick': 'Выберите агента',
  'tenrouter.marketplace.submit': 'Отправить на модерацию',
  'tenrouter.marketplace.submitted': 'Отправлено на модерацию.',
  'tenrouter.marketplace.mcpSubmitTitle': 'Поделиться MCP-сервером',
  'tenrouter.marketplace.mcpSubmitLead':
    'Откройте свой MCP-сервер и нажмите «Добавить в маркетплейс». После модерации он появится здесь для всех.',
  'tenrouter.marketplace.mcpSubmitButton': 'Добавить в маркетплейс',
  'tenrouter.marketplace.mcpSubmitDialog': (v) =>
    `Добавить ${v?.name ?? ''} в маркетплейс`,
  'tenrouter.marketplace.fieldTitle': 'Название',
  'tenrouter.marketplace.fieldDescription': 'Описание',
  'tenrouter.marketplace.secretsTitle': 'Секреты',
  'tenrouter.marketplace.secretsLead':
    'Отмеченные значения не отправляются: каждый, кто установит сервер, введёт свои. Неотмеченные уйдут как есть.',
  'tenrouter.marketplace.secretSource.env': (v) =>
    `Переменная ${v?.name ?? ''}`,
  'tenrouter.marketplace.secretSource.header': (v) =>
    `Заголовок ${v?.name ?? ''}`,
  'tenrouter.marketplace.secretSource.query': (v) =>
    `Параметр URL ${v?.name ?? ''}`,
  'tenrouter.marketplace.noUserAgents':
    'У вас пока нет личных агентов. Создайте агента на вкладке «Установленные».',
  'tenrouter.marketplace.status.pending': 'На модерации',
  'tenrouter.marketplace.status.approved': 'Опубликован',
  'tenrouter.marketplace.status.rejected': 'Отклонён',
  'tenrouter.marketplace.error.not_configured':
    'Подключите ключ 10Router, чтобы пользоваться маркетплейсом.',
  'tenrouter.marketplace.error.unavailable':
    'Маркетплейс на 10r.sokolov.io пока не включён.',
  'tenrouter.marketplace.error.network':
    'Не удалось связаться с 10r.sokolov.io.',
};
