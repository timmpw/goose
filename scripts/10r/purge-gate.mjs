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
import { brandPattern, hostPattern, termPattern } from './forbidden.mjs';

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
);
const args = new Set(process.argv.slice(2));
const scanSource = !args.has('--bundle');
const scanBundle = !args.has('--source');
const asJson = args.has('--json');

const brandSourceFiles =
  /\.(?:tsx|html)$|(?:^|\/)i18n[^/]*\.ts$|\/locales\/[^/]+\.(?:js|json)$|core\/src\/core\/prompts\.ts$/;

const sourceSkip = [
  /^NOTICE$/,
  /^LICENSE$/,
  /^FORK\.md$/,
  /(?:^|\/)THIRD_PARTY_NOTICES[^/]*$/,
  /(?:^|\/)NOTICES?\.txt$/,
  /^scripts\/10r\/(?:purge-gate|forbidden)\.mjs$/,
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

// Characters on each side of a match that allow-list line patterns see.
const CONTEXT = 120;

const licenseHeader =
  /^\s*(?:\*|\/\/|#|<!--)?\s*(?:Copyright|@license|SPDX-License-Identifier)\b/;

const allowEntries = loadAllowList();

const hits = [];
if (scanSource) scanSources();
if (scanBundle) scanBundles();

// Entries can target sources or the bundle, so staleness is only meaningful
// when both were scanned.
const unusedAllows =
  scanSource && scanBundle ? allowEntries.filter((entry) => !entry.used) : [];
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
    const checks = [];
    if (!comment) checks.push(['host', hostPattern], ['term', termPattern]);
    if (brand) checks.push(['brand', brandPattern]);
    const kinds = new Set();
    let context = '';
    for (const [kind, pattern] of checks) {
      if (!pattern.test(line)) continue;
      // Judge every match on its own surroundings so one allow entry cannot
      // cover an unrelated host on the same (minified) line.
      for (const match of line.matchAll(
        new RegExp(pattern.source, `${pattern.flags}g`),
      )) {
        const around = line.slice(
          Math.max(0, match.index - CONTEXT),
          match.index + match[0].length + CONTEXT,
        );
        if (isAllowed(relative, around)) continue;
        kinds.add(kind);
        context ||= around;
      }
    }
    if (kinds.size === 0) continue;
    hits.push({
      file: relative,
      line: index + 1,
      kind: [...kinds].join(','),
      text: line.length > 400 ? context : line,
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
