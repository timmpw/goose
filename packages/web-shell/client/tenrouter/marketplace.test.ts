/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import { agentMarkdown, buildMcpServerConfig } from './marketplace';

describe('buildMcpServerConfig', () => {
  it('passes stdio variables as the environment', () => {
    expect(
      buildMcpServerConfig(
        {
          transport: 'stdio',
          command: 'npx',
          args: ['-y', 'jira-mcp', '--site=${SITE}'],
          env: [],
        },
        { JIRA_TOKEN: 'secret', SITE: 'acme', EMPTY: ' ' },
        'Jira',
      ),
    ).toEqual({
      command: 'npx',
      args: ['-y', 'jira-mcp', '--site=acme'],
      env: { JIRA_TOKEN: 'secret', SITE: 'acme' },
      description: 'Jira',
    });
  });

  it('fills placeholders in remote headers and maps http to httpUrl', () => {
    const config = {
      transport: 'http',
      url: 'https://mcp.example.com/${TEAM}',
      headers: { Authorization: 'Bearer ${TOKEN}' },
      env: [],
    };
    expect(
      buildMcpServerConfig(config, { TOKEN: 't1', TEAM: 'core' }, ''),
    ).toEqual({
      httpUrl: 'https://mcp.example.com/core',
      headers: { Authorization: 'Bearer t1' },
    });
    expect(
      buildMcpServerConfig({ ...config, transport: 'sse' }, {}, ''),
    ).toEqual({
      url: 'https://mcp.example.com/${TEAM}',
      headers: { Authorization: 'Bearer ${TOKEN}' },
    });
  });
});

describe('agentMarkdown', () => {
  it('writes a subagent file with quoted frontmatter', () => {
    expect(
      agentMarkdown({
        name: 'reviewer',
        description: 'Reviews: strictly',
        systemPrompt: '  Be strict.\n',
        tools: ['read_file'],
      }),
    ).toBe(
      [
        '---',
        'name: "reviewer"',
        'description: "Reviews: strictly"',
        'tools:',
        '  - "read_file"',
        '---',
        '',
        'Be strict.',
        '',
      ].join('\n'),
    );
  });
});
