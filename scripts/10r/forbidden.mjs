/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

// Shared by the purge gate and the build steps that filter bundled content.

// Vendor clouds the fork must never reach: matched anywhere.
export const forbiddenHosts = [
  'aliyuncs\\.com',
  'aliyun\\.com',
  'aliyun-inc\\.com',
  'alibaba-inc\\.com',
  'alibabacloud\\.com',
  'alicdn\\.com',
  'alicloudapi\\.com',
  'dashscope(?:-[a-z]+)?\\.',
  '(?<![\\w.-])qwen\\.ai',
  'qwenlm\\.ai',
  'qianwenai\\.com',
  'qwencloud',
  'modelscope\\.(?:cn|ai)',
  'idealab\\.',
  'routify',
  'dingtalk\\.com',
  'feishu\\.cn',
  'larksuite\\.com',
  'weixin\\.qq\\.com',
  '(?<![\\w-])qq\\.com',
  'generativelanguage\\.googleapis',
  'aiplatform\\.googleapis',
  'cloudcode-pa\\.googleapis',
  'iamcredentials\\.googleapis',
  'oauth2\\.googleapis',
  'accounts\\.google\\.com',
  'fonts\\.googleapis\\.com',
  'fonts\\.gstatic\\.com',
  'chromewebstore\\.google\\.com',
  'unpkg\\.com',
  'cdn\\.jsdelivr\\.net',
  'models\\.dev',
  'github\\.com/QwenLM',
  'raw\\.githubusercontent\\.com/QwenLM',
  'api\\.github\\.com/repos/QwenLM',
  'qwenlm\\.github\\.io',
  'ghcr\\.io/qwenlm',
  'oss-cn-',
  'posthog\\.com',
  'sentry\\.io',
  'segment\\.(?:io|com)\\b',
  'mixpanel\\.com',
  'amplitude\\.com',
];

// Third-party model gateways: hostname comparisons in wire-compat code are
// fine; a URL (default endpoint) is not.
export const forbiddenUrls = [
  'openrouter\\.ai',
  'api\\.deepseek\\.com',
  'api\\.x\\.ai',
  'api\\.moonshot',
  'api\\.minimax',
  'bigmodel\\.cn',
  'api\\.z\\.ai',
  'requesty\\.ai',
];

export const forbiddenTerms = [
  'new GoogleGenAI\\b',
  'google-auth-library',
  'QwenLogger',
  'x-dashscope',
  'ArmsRum',
];

// User-facing product names of the upstream projects. Checked in UI sources
// and built UI only; code identifiers such as `qwenDesktop` are allowed.
export const forbiddenBrandSource = ['Qwen Code', 'Gemini CLI', 'Alibaba'];
export const hostPattern = new RegExp(
  `(?:${forbiddenHosts.join('|')})|https?://(?:[\\w-]+\\.)*(?:${forbiddenUrls.join('|')})`,
  'i',
);
export const termPattern = new RegExp(`(?:${forbiddenTerms.join('|')})`);
export const brandPattern = new RegExp(`(?:${forbiddenBrandSource.join('|')})`);
