/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import { authCommandMetadata } from './auth-command-metadata.js';
import type { Argv, CommandModule } from 'yargs';
import { t } from '../i18n/index.js';

const shouldUseColor = () =>
  Boolean(process.stdout.isTTY && !process.env['NO_COLOR']);

const color = (value: string, code: string) =>
  shouldUseColor() ? `\x1b[${code}m${value}\x1b[0m` : value;

const cyan = (value: string) => color(value, '36');
const yellow = (value: string) => color(value, '33');

export const buildRemovalNotice = (): string =>
  [
    '',
    yellow(t('⚠  qwen auth has been removed.')),
    '',
    `  ${cyan(t('Interactive'))}   →  ${t('run qwen and use /auth to enter your 10Router API key')}`,
    `  ${cyan(t('CI / Headless'))} →  ${t('set TENROUTER_API_KEY')}`,
    '',
    `  ${t('Check auth status')} → ${cyan('/doctor')}`,
    '',
  ].join('\n');

export const printRemovalNotice = () => {
  process.stdout.write(buildRemovalNotice(), () => process.exit(0));
};

const legacySubcommands = [
  'status',
  'coding-plan',
  'openrouter',
  'requesty',
  'api-key',
  'qwen-oauth',
];

export const authCommand: CommandModule = {
  ...authCommandMetadata,
  builder: (yargs: Argv) => {
    let y = yargs.version(false).strict(false);
    for (const name of legacySubcommands) {
      y = y.command({
        command: `${name} [legacyArgs..]`,
        describe: false,
        builder: (subYargs: Argv) => subYargs.strict(false),
        handler: printRemovalNotice,
      });
    }
    return y;
  },
  handler: printRemovalNotice,
};
