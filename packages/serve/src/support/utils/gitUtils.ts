/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import * as childProcess from 'node:child_process';
import { createDebugLogger } from '@qwen-code/qwen-code-core/utils/debugLogger.js';

const debugLogger = createDebugLogger('GIT');

interface GitCommandOptions {
  cwd?: string;
}

async function runGit(
  args: string[],
  opts: GitCommandOptions = {},
): Promise<string> {
  return await new Promise<string>((resolve, reject) => {
    childProcess.execFile(
      'git',
      args,
      {
        encoding: 'utf-8',
        ...(opts.cwd ? { cwd: opts.cwd } : {}),
      },
      (err, stdout) => {
        if (err) {
          reject(err);
          return;
        }
        resolve(String(stdout ?? '').trim());
      },
    );
  });
}

export const isGitHubRepositoryAsync = async (
  opts: GitCommandOptions = {},
): Promise<boolean> => {
  try {
    const remotes = await runGit(['remote', '-v'], opts);

    return remotes.split('\n').some((line) => {
      const remoteUrl = line.trim().split(/\s+/)[1];
      return remoteUrl ? isGitHubRemoteUrl(remoteUrl) : false;
    });
  } catch (_error) {
    debugLogger.debug(`Failed to get git remote:`, _error);
    return false;
  }
};

function isGitHubRemoteUrl(remoteUrl: string): boolean {
  if (remoteUrl.startsWith('git@github.com:')) {
    return true;
  }
  if (remoteUrl.startsWith('git@')) {
    return false;
  }

  try {
    return new URL(remoteUrl).hostname === 'github.com';
  } catch {
    return false;
  }
}

export const getGitRepoRootAsync = async (
  opts: GitCommandOptions = {},
): Promise<string> => {
  const gitRepoRoot = await runGit(['rev-parse', '--show-toplevel'], opts);

  if (!gitRepoRoot) {
    throw new Error(`Git repo returned empty value`);
  }

  return gitRepoRoot;
};

export async function getGitHubRepoInfoAsync(
  opts: GitCommandOptions = {},
): Promise<{
  owner: string;
  repo: string;
}> {
  return parseGitHubRepoInfo(
    await runGit(['remote', 'get-url', 'origin'], opts),
  );
}

function parseGitHubRepoInfo(remoteUrl: string): {
  owner: string;
  repo: string;
} {
  // Handle SCP-style SSH URLs (git@github.com:owner/repo.git)
  let urlToParse = remoteUrl;
  if (remoteUrl.startsWith('git@github.com:')) {
    urlToParse = remoteUrl.replace('git@github.com:', '');
  } else if (remoteUrl.startsWith('git@')) {
    // SSH URL for a different provider (GitLab, Bitbucket, etc.)
    throw new Error(
      `Owner & repo could not be extracted from remote URL: ${remoteUrl}`,
    );
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(urlToParse, 'https://github.com');
  } catch {
    throw new Error(
      `Owner & repo could not be extracted from remote URL: ${remoteUrl}`,
    );
  }

  if (parsedUrl.hostname !== 'github.com') {
    throw new Error(
      `Owner & repo could not be extracted from remote URL: ${remoteUrl}`,
    );
  }

  const parts = parsedUrl.pathname.split('/').filter((part) => part !== '');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new Error(
      `Owner & repo could not be extracted from remote URL: ${remoteUrl}`,
    );
  }

  return { owner: parts[0], repo: parts[1].replace(/\.git$/, '') };
}
