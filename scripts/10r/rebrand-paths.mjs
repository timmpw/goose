#!/usr/bin/env node
/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

// Renames the on-disk identity of the product: the `.qwen` config directory,
// the `QWEN.md` context file and the system settings locations. Upstream
// hard-codes these literals in hundreds of places, so instead of editing them
// by hand the fork re-runs this codemod after every upstream merge.
// Idempotent; `--check` exits 1 when something is left to rewrite.
//
//   node scripts/10r/rebrand-paths.mjs [--check]

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
);
const check = process.argv.includes('--check');

const scopes = /^(?:packages|integrations|integration-tests|scripts)\//;
const skip = [
  /^scripts\/10r\//,
  /(?:^|\/)CHANGELOG[^/]*\.md$/,
  /(?:^|\/)(?:package-lock\.json|Cargo\.lock)$/,
];
const textFile =
  /\.(?:[cm]?[jt]sx?|json|jsonc|rs|toml|md|sh|ps1|py|html|css|snap|txt|ya?ml|nsh|plist)$/;

const rules = [
  // `.qwen` as a path segment: quoted, after a separator, `~`, whitespace,
  // a gitignore `!`, a pathspec `)` or CJK punctuation.
  [/(?<=['"`/~\\()!>、（\s])\.qwen(?=['"`/\\)}。\s,]|$)/gm, '.10router'],
  [/\$\{path\.sep\}\.qwen\$\{path\.sep\}/g, '${path.sep}.10router${path.sep}'],
  // `\.qwen[\\/]` inside regex literals.
  [/\\\.qwen(?=\[)/g, '\\.10router'],
  [/\bQWEN\.md\b/g, '10ROUTER.md'],
  [/Application Support\/QwenCode/g, 'Application Support/10Router'],
  [/ProgramData(\\{1,2})qwen-code/g, 'ProgramData$110router'],
  [/\/etc\/qwen-code/g, '/etc/10router'],
];

const files = execFileSync('git', ['ls-files', '-z'], {
  cwd: root,
  encoding: 'utf8',
  maxBuffer: 256 * 1024 * 1024,
})
  .split('\0')
  .filter(
    (file) =>
      scopes.test(file) &&
      textFile.test(file) &&
      !skip.some((pattern) => pattern.test(file)),
  );

let changed = 0;
for (const file of files) {
  const absolute = path.join(root, file);
  if (!fs.existsSync(absolute)) continue;
  const before = fs.readFileSync(absolute, 'utf8');
  let after = before;
  for (const [pattern, replacement] of rules) {
    after = after.replace(pattern, replacement);
  }
  if (after === before) continue;
  changed++;
  if (check) console.log(file);
  else fs.writeFileSync(absolute, after);
}

const renames = files.filter((file) => path.basename(file) === 'QWEN.md');
for (const file of renames) {
  changed++;
  if (check) {
    console.log(`${file} (rename)`);
    continue;
  }
  execFileSync(
    'git',
    ['mv', file, path.join(path.dirname(file), '10ROUTER.md')],
    { cwd: root },
  );
}

console.log(
  `rebrand-paths: ${changed} file(s) ${check ? 'need rewriting' : 'rewritten'}`,
);
process.exit(check && changed > 0 ? 1 : 0);
