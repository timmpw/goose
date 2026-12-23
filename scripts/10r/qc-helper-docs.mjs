/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

// Builds the docs bundled with the qc-helper skill from upstream `docs/users`:
// drops pages about removed features, rebrands the rest, overlays the
// 10Router pages from `qc-helper-docs/`, unlinks vendor-cloud URLs and drops
// the lines that still mention them.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { brandPattern, hostPattern, termPattern } from './forbidden.mjs';

const overlayDir = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  'qc-helper-docs',
);

const removedPages = [
  /\.zh-CN\.md$/,
  /(?:^|\/)managed-/,
  /(?:^|\/)hosted-/,
  /^qwen-serve-(?:mobile|remote|channels)/,
  /^features\/channels\/(?!(?:_meta\.ts|overview|telegram|github|gitlab|email|generic-webhook|plugins)\b)/,
  /^features\/(?:qwen-live|voice-input|image-generation|mem0|omni-|batch)/,
  /^integration-github-action\.md$/,
];

const rebrand = [
  [/Qwen Code/g, '10Router'],
  [/\bqwen serve\b/g, '10router serve'],
  [/(^|[\s`(])qwen(?=[\s`)]|$)/gm, '$110router'],
  [/~\/\.qwen\b/g, '~/.10router'],
  [/(^|[\s`'"(/])\.qwen(?=[/\s`'")]|$)/gm, '$1.10router'],
  [/\bQWEN\.md\b/g, '10ROUTER.md'],
];

export function buildQcHelperDocs(sourceDir, destDir) {
  const skipped = [];
  fs.rmSync(destDir, { recursive: true, force: true });
  for (const relative of walk(sourceDir)) {
    if (removedPages.some((pattern) => pattern.test(relative))) continue;
    const from = path.join(sourceDir, relative);
    const to = path.join(destDir, relative);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    if (!/\.mdx?$/.test(relative)) {
      fs.copyFileSync(from, to);
      continue;
    }
    let text = fs.readFileSync(from, 'utf8');
    for (const [pattern, replacement] of rebrand) {
      text = text.replace(pattern, replacement);
    }
    text = text.replace(/\[([^\]]*)\]\(([^)\s]+)\)/g, (link, label, url) =>
      hostPattern.test(url) ? label : link,
    );
    const lines = text.split('\n');
    const kept = lines.filter(
      (line) =>
        !hostPattern.test(line) &&
        !termPattern.test(line) &&
        !brandPattern.test(line),
    );
    if (kept.length < lines.length)
      skipped.push(`${relative} (${lines.length - kept.length} line(s))`);
    fs.writeFileSync(to, kept.join('\n'));
  }
  for (const relative of walk(overlayDir)) {
    const to = path.join(destDir, relative);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(path.join(overlayDir, relative), to);
  }
  return { skipped };
}

function* walk(root, prefix = '') {
  if (!fs.existsSync(root)) return;
  for (const entry of fs.readdirSync(path.join(root, prefix), {
    withFileTypes: true,
  })) {
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) yield* walk(root, relative);
    else if (entry.isFile()) yield relative;
  }
}
