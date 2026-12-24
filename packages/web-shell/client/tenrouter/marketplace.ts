/**
 * @license
 * Copyright 2026 10Router
 * SPDX-License-Identifier: Apache-2.0
 */

export type MarketplaceKind = 'mcp' | 'agents';

export interface MarketplaceEntry {
  id: number;
  kind: string;
  slug: string;
  title: string;
  description: string;
  logo_url: string;
  install_count: number;
}

export interface MarketplaceEnv {
  name: string;
  description: string;
  required: boolean;
  secret: boolean;
}

export interface MarketplaceMcpConfig {
  transport: 'stdio' | 'http' | 'sse' | string;
  url?: string;
  command?: string;
  args?: string[];
  headers?: Record<string, string>;
  env: MarketplaceEnv[];
}

export interface MarketplaceSubmission {
  id: number;
  slug: string;
  title: string;
  status: 'pending' | 'approved' | 'rejected' | string;
  reject_reason: string;
  created_at: string;
}

export interface MarketplaceAgentConfig {
  name: string;
  description: string;
  systemPrompt: string;
  tools?: string[];
  disallowedTools?: string[];
  color?: string;
}

const PLACEHOLDER = /\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g;

function fill(value: string, values: Record<string, string>): string {
  return value.replace(PLACEHOLDER, (match, name: string) =>
    name in values ? values[name] : match,
  );
}

/**
 * The settings entry for a hub MCP server: stdio gets the variables as its
 * environment; for remote servers `${NAME}` in headers and the URL is
 * replaced with the value the user entered.
 */
export function buildMcpServerConfig(
  config: MarketplaceMcpConfig,
  values: Record<string, string>,
  description: string,
): Record<string, unknown> {
  const provided = Object.fromEntries(
    Object.entries(values).filter(([, value]) => value.trim() !== ''),
  );
  const headers = config.headers
    ? Object.fromEntries(
        Object.entries(config.headers).map(([key, value]) => [
          key,
          fill(value, provided),
        ]),
      )
    : undefined;
  const common = description ? { description } : {};
  if (config.transport === 'stdio') {
    return {
      command: config.command,
      ...(config.args?.length
        ? { args: config.args.map((arg) => fill(arg, provided)) }
        : {}),
      ...(Object.keys(provided).length ? { env: provided } : {}),
      ...common,
    };
  }
  const url = fill(config.url ?? '', provided);
  return {
    ...(config.transport === 'sse' ? { url } : { httpUrl: url }),
    ...(headers && Object.keys(headers).length ? { headers } : {}),
    ...common,
  };
}

function yamlString(value: string): string {
  return JSON.stringify(value);
}

/** A subagent file for submission: JSON-quoted scalars are valid YAML. */
export function agentMarkdown(agent: MarketplaceAgentConfig): string {
  const lines = [
    '---',
    `name: ${yamlString(agent.name)}`,
    `description: ${yamlString(agent.description)}`,
  ];
  if (agent.tools?.length) {
    lines.push(
      'tools:',
      ...agent.tools.map((tool) => `  - ${yamlString(tool)}`),
    );
  }
  if (agent.disallowedTools?.length) {
    lines.push(
      'disallowedTools:',
      ...agent.disallowedTools.map((tool) => `  - ${yamlString(tool)}`),
    );
  }
  if (agent.color) lines.push(`color: ${yamlString(agent.color)}`);
  lines.push('---', '', agent.systemPrompt.trim(), '');
  return lines.join('\n');
}
