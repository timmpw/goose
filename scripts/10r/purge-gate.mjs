#!/usr/bin/env node
/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

// Fails when vendor-cloud hosts, telemetry SDKs or upstream product branding
// reappear in tracked sources or in the built bundle. Upstream adds new
// providers and network features regularly; run this after every sync.
//
//   node scripts/10r/purge-gate.mjs            # sources + bundle (if built)
//   node scripts/10r/purge-gate.mjs --source   # tracked sources only
//   node scripts/10r/purge-gate.mjs --bundle   # build outputs only
//   node scripts/10r/purge-gate.mjs --json     # machine-readable hits

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
);
const args = new Set(process.argv.slice(2));
const scanSource = !args.has('--bundle');
const scanBundle = !args.has('--source');
const asJson = args.has('--json');

// Vendor clouds the fork must never reach: matched anywhere.
const forbiddenHosts = [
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
const forbiddenUrls = [
  'openrouter\\.ai',
  'api\\.deepseek\\.com',
  'api\\.x\\.ai',
  'api\\.moonshot',
  'api\\.minimax',
  'bigmodel\\.cn',
  'api\\.z\\.ai',
  'requesty\\.ai',
];

const forbiddenTerms = [
  'new GoogleGenAI\\b',
  'google-auth-library',
  'QwenLogger',
  'x-dashscope',
  'ArmsRum',
];

// User-facing product names of the upstream projects. Checked in UI sources
// and built UI only; code identifiers such as `qwenDesktop` are allowed.
const forbiddenBrandSource = ['Qwen Code', 'Gemini CLI', 'Alibaba'];
const brandSourceFiles =
  /\.(?:tsx|html)$|(?:^|\/)i18n[^/]*\.ts$|\/locales\/[^/]+\.(?:js|json)$|core\/src\/core\/prompts\.ts$/;

const sourceSkip = [
  /^NOTICE$/,
  /^LICENSE$/,
  /^FORK\.md$/,
  /(?:^|\/)THIRD_PARTY_NOTICES[^/]*$/,
  /(?:^|\/)NOTICES?\.txt$/,
  /^scripts\/10r\/purge-gate\.mjs$/,
  /^\.purge-allow$/,
  /^pnpm-lock\.yaml$/,
  /(?:^|\/)package-lock\.json$/,
  /(?:^|\/)Cargo\.lock$/,
  /^docs\//,
  /^docs-site\//,
  /(?:^|\/)CHANGELOG[^/]*\.md$/,
  /\.(?:png|jpe?g|gif|ico|icns|woff2?|ttf|otf|wasm|node|zip|gz|tgz|pdf|mp3|wav|mp4|webm)$/i,
];

const bundleRoots = [
  'dist',
  'packages/web-shell/dist',
  'packages/desktop/runtime/qwen-code/lib',
];
const bundleSkip = [
  /\/node_modules\/@google\/genai\//,
  /\.(?:map|png|jpe?g|gif|ico|icns|woff2?|ttf|otf|wasm|node|zip|gz|tgz|pdf|mp3|wav)$/i,
  /\/LICENSE[^/]*$/i,
  /\/THIRD_PARTY_NOTICES[^/]*$/i,
];

// Tests and fixtures are not shipped; the bundle scan covers shipped code.
const testFile =
  /\.(?:test|spec|dom\.test)\.[cm]?[jt]sx?$|__tests__\/|__snapshots__\/|__fixtures__\/|\/e2e\/|\/fixtures?\/|(?:^|\/)tests?\/|^integration-tests\//;

// Source comments may cite upstream issues or vendor wire quirks.
const commentLine = /^\s*(?:\/\/|\/?\*|#(?!!)|<!--)/;

const licenseHeader =
  /^\s*(?:\*|\/\/|#|<!--)?\s*(?:Copyright|@license|SPDX-License-Identifier)\b/;

const allowEntries = loadAllowList();

const hostPattern = new RegExp(
  `(?:${forbiddenHosts.join('|')})|https?://(?:[\\w-]+\\.)*(?:${forbiddenUrls.join('|')})`,
  'i',
);
const termPattern = new RegExp(`(?:${forbiddenTerms.join('|')})`);
const brandPattern = new RegExp(`(?:${forbiddenBrandSource.join('|')})`);

const hits = [];
if (scanSource) scanSources();
if (scanBundle) scanBundles();

const unusedAllows = allowEntries.filter((entry) => !entry.used);
for (const entry of unusedAllows) {
  hits.push({
    file: '.purge-allow',
    line: entry.lineNumber,
    kind: 'stale-allow',
    text: entry.raw,
  });
}

if (asJson) {
  process.stdout.write(`${JSON.stringify(hits, null, 2)}\n`);
} else if (hits.length === 0) {
  console.log('purge-gate: clean');
} else {
  for (const hit of hits) {
    console.log(
      `${hit.file}:${hit.line}: [${hit.kind}] ${hit.text.trim().slice(0, 200)}`,
    );
  }
  console.log(`\npurge-gate: ${hits.length} finding(s)`);
}
process.exit(hits.length === 0 ? 0 : 1);

function scanSources() {
  const files = execFileSync('git', ['ls-files', '-z'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
  })
    .split('\0')
    .filter(Boolean)
    .filter((file) => !sourceSkip.some((pattern) => pattern.test(file)));
  for (const file of files) {
    const absolute = path.join(root, file);
    if (!fs.existsSync(absolute)) continue;
    if (testFile.test(file)) continue;
    scanFile(file, absolute, {
      brand: brandSourceFiles.test(file),
      skipComments: true,
    });
  }
}

function scanBundles() {
  for (const bundleRoot of bundleRoots) {
    const absoluteRoot = path.join(root, bundleRoot);
    if (!fs.existsSync(absoluteRoot)) continue;
    for (const absolute of walk(absoluteRoot)) {
      const relative = path.relative(root, absolute);
      if (bundleSkip.some((pattern) => pattern.test(`/${relative}`))) continue;
      scanFile(relative, absolute, {
        brand:
          /\.(?:html|js)$/.test(relative) && relative.includes('web-shell'),
      });
    }
  }
}

function scanFile(relative, absolute, { brand, skipComments = false }) {
  let content;
  try {
    const stat = fs.statSync(absolute);
    if (!stat.isFile() || stat.size > 20 * 1024 * 1024) return;
    content = fs.readFileSync(absolute, 'utf8');
  } catch {
    return;
  }
  if (content.includes('\u0000')) return;
  const lines = content.split('\n');
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    if (licenseHeader.test(line)) continue;
    const comment = skipComments && commentLine.test(line);
    const kinds = [];
    if (!comment && hostPattern.test(line)) kinds.push('host');
    if (!comment && termPattern.test(line)) kinds.push('term');
    if (brand && brandPattern.test(line)) kinds.push('brand');
    if (kinds.length === 0) continue;
    if (isAllowed(relative, line)) continue;
    hits.push({
      file: relative,
      line: index + 1,
      kind: kinds.join(','),
      text: line,
    });
  }
}

function isAllowed(file, line) {
  let allowed = false;
  for (const entry of allowEntries) {
    if (entry.path.test(file) && entry.line.test(line)) {
      entry.used = true;
      allowed = true;
    }
  }
  return allowed;
}

function loadAllowList() {
  const file = path.join(root, '.purge-allow');
  if (!fs.existsSync(file)) return [];
  return fs
    .readFileSync(file, 'utf8')
    .split('\n')
    .map((raw, index) => ({ raw, lineNumber: index + 1 }))
    .filter(({ raw }) => raw.trim() && !raw.trim().startsWith('#'))
    .map(({ raw, lineNumber }) => {
      const body = raw.replace(/\s+#\s.*$/, '').trim();
      const separator = body.indexOf(' :: ');
      if (separator === -1) {
        throw new Error(
          `.purge-allow:${lineNumber}: expected "<path regex> :: <line regex> # reason"`,
        );
      }
      return {
        raw,
        lineNumber,
        path: new RegExp(body.slice(0, separator).trim()),
        line: new RegExp(body.slice(separator + 4).trim()),
        used: false,
      };
    });
}

function* walk(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) yield* walk(absolute);
    else if (entry.isFile()) yield absolute;
  }
}
