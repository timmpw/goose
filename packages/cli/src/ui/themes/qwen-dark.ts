/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import { type ColorsTheme, Theme } from './theme.js';
import { darkSemanticColors } from './semantic-tokens.js';

const qwenDarkColors: ColorsTheme = {
  type: 'dark',
  Background: '#0E1016',
  Foreground: '#E6EAF2',
  LightBlue: '#769DF9',
  AccentBlue: '#4A7EF7',
  AccentPurple: '#A78BFA',
  AccentCyan: '#5EC8E5',
  AccentGreen: '#5FD49A',
  AccentYellow: '#F2C14E',
  AccentRed: '#F2667A',
  AccentYellowDim: '#8B7530',
  AccentRedDim: '#8B3A4A',
  DiffAdded: '#5FD49A',
  DiffRemoved: '#F2667A',
  Comment: '#7C8597',
  Gray: '#98A1B3',
  GradientColors: ['#2463F5', '#769DF9'],
};

export const QwenDark: Theme = new Theme(
  '10Router Dark',
  'dark',
  {
    hljs: {
      display: 'block',
      overflowX: 'auto',
      padding: '0.5em',
      background: qwenDarkColors.Background,
      color: qwenDarkColors.Foreground,
    },
    'hljs-keyword': {
      color: qwenDarkColors.AccentYellow,
    },
    'hljs-literal': {
      color: qwenDarkColors.AccentPurple,
    },
    'hljs-symbol': {
      color: qwenDarkColors.AccentCyan,
    },
    'hljs-name': {
      color: qwenDarkColors.LightBlue,
    },
    'hljs-link': {
      color: qwenDarkColors.AccentBlue,
    },
    'hljs-function .hljs-keyword': {
      color: qwenDarkColors.AccentYellow,
    },
    'hljs-subst': {
      color: qwenDarkColors.Foreground,
    },
    'hljs-string': {
      color: qwenDarkColors.AccentGreen,
    },
    'hljs-title': {
      color: qwenDarkColors.AccentYellow,
    },
    'hljs-type': {
      color: qwenDarkColors.AccentBlue,
    },
    'hljs-attribute': {
      color: qwenDarkColors.AccentYellow,
    },
    'hljs-bullet': {
      color: qwenDarkColors.AccentYellow,
    },
    'hljs-addition': {
      color: qwenDarkColors.AccentGreen,
    },
    'hljs-variable': {
      color: qwenDarkColors.Foreground,
    },
    'hljs-template-tag': {
      color: qwenDarkColors.AccentYellow,
    },
    'hljs-template-variable': {
      color: qwenDarkColors.AccentYellow,
    },
    'hljs-comment': {
      color: qwenDarkColors.Comment,
      fontStyle: 'italic',
    },
    'hljs-quote': {
      color: qwenDarkColors.AccentCyan,
      fontStyle: 'italic',
    },
    'hljs-deletion': {
      color: qwenDarkColors.AccentRed,
    },
    'hljs-meta': {
      color: qwenDarkColors.AccentYellow,
    },
    'hljs-doctag': {
      fontWeight: 'bold',
    },
    'hljs-strong': {
      fontWeight: 'bold',
    },
    'hljs-emphasis': {
      fontStyle: 'italic',
    },
  },
  qwenDarkColors,
  {
    ...darkSemanticColors,
    text: {
      ...darkSemanticColors.text,
      secondary: qwenDarkColors.Gray,
    },
    background: {
      ...darkSemanticColors.background,
      primary: qwenDarkColors.Background,
      surface: '#242424',
      code: '#1c1c1c',
    },
    border: { default: '#44444b', focused: '#77717f' },
    ui: {
      ...darkSemanticColors.ui,
      comment: qwenDarkColors.Comment,
      symbol: qwenDarkColors.Gray,
      gradient: qwenDarkColors.GradientColors,
    },
  },
);
