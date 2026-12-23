#!/usr/bin/env node
/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

// Turns failed vitest cases from packages/*/junit.xml into GitHub Actions
// error annotations, which are readable without access to the job log.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = new URL('../..', import.meta.url).pathname;
const workspaceDirs = ['packages', 'packages/channels', 'integrations']
  .map((dir) => join(root, dir))
  .filter((dir) => existsSync(dir))
  .flatMap((dir) =>
    readdirSync(dir)
      .sort()
      .map((name) => join(dir, name)),
  );

const decode = (s) =>
  s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) =>
      String.fromCodePoint(parseInt(h, 16)),
    )
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&amp;/g, '&');

const escapeData = (s) =>
  s.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
const escapeProperty = (s) =>
  escapeData(s).replace(/:/g, '%3A').replace(/,/g, '%2C');

const testcase =
  /<testcase classname="([^"]*)" name="([^"]*)"[^>]*>([\s\S]*?)<\/testcase>/g;
const failure = /<(failure|error)(?: message="([^"]*)")?[^>]*>/;

let total = 0;
for (const dir of workspaceDirs) {
  const pkg = relative(root, dir);
  const report = join(dir, 'junit.xml');
  if (!existsSync(report)) continue;
  const xml = readFileSync(report, 'utf8');
  const failed = [];
  for (const [, file, name, body] of xml.matchAll(testcase)) {
    const hit = failure.exec(body);
    if (!hit) continue;
    const message = decode(hit[2] ?? hit[1])
      .replace(/\x1b?\[[0-9;]*m/g, '')
      .split('\n')[0]
      .slice(0, 300);
    failed.push(`${decode(file)} > ${decode(name)}\n    ${message}`);
  }
  if (failed.length === 0) continue;
  total += failed.length;
  console.log(
    `::error title=${escapeProperty(`${pkg}: ${failed.length} failed test(s)`)}::${escapeData(failed.join('\n'))}`,
  );
}
// A run can fail outside any test case (unhandled errors, a crashed worker,
// a timeout); junit has nothing then, so surface the tail of the raw output.
const outputLog = join(root, 'test-output.log');
if (total === 0 && existsSync(outputLog)) {
  const tail = readFileSync(outputLog, 'utf8')
    .replace(/\x1b\[[0-9;]*m/g, '')
    .split('\n')
    .slice(-80)
    .join('\n');
  console.log(
    `::error title=${escapeProperty('Test output tail')}::${escapeData(tail)}`,
  );
}
console.log(`junit-annotations: ${total} failed test(s)`);
