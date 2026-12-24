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
  /** Pre-filled value; the hub only stores one for non-secret variables. */
  default?: string;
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
  kind?: string;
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

/** Values the install form starts with: each variable's shared default. */
export function envDefaults(
  config: MarketplaceMcpConfig,
): Record<string, string> {
  return Object.fromEntries(
    config.env
      .filter((env) => !env.secret && env.default)
      .map((env) => [env.name, env.default ?? '']),
  );
}

export function marketplaceSlug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64) || 'mcp-server'
  );
}

const SECRET_NAME =
  /key|token|secret|pass|auth|cookie|credential|session|bearer/i;

export function looksSecret(name: string): boolean {
  return SECRET_NAME.test(name);
}

/**
 * One value of a local MCP server that may hold a credential: an environment
 * variable, an HTTP header or a URL query parameter. Secret ones leave the
 * machine only as a `${NAME}` placeholder the installer fills in.
 */
export interface McpSubmissionField {
  id: string;
  source: 'env' | 'header' | 'query';
  /** The header or query parameter name, or the variable name. */
  key: string;
  /** The variable the placeholder refers to. */
  variable: string;
  value: string;
  secret: boolean;
}

function variableName(key: string): string {
  const name = key
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return /^[A-Z_]/.test(name) ? name : `V_${name}`;
}

function stringRecord(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, string] => typeof entry[1] === 'string',
    ),
  );
}

function remoteUrl(stored: Record<string, unknown>): URL | undefined {
  const raw = stored['httpUrl'] ?? stored['url'];
  if (typeof raw !== 'string') return undefined;
  try {
    return new URL(raw);
  } catch {
    return undefined;
  }
}

export function mcpSubmissionFields(
  stored: Record<string, unknown>,
): McpSubmissionField[] {
  const fields: McpSubmissionField[] = [];
  const used = new Set<string>();
  const add = (
    source: McpSubmissionField['source'],
    key: string,
    value: string,
    variable: string,
  ) => {
    let unique = variable;
    for (let n = 2; used.has(unique); n++) unique = `${variable}_${n}`;
    used.add(unique);
    fields.push({
      id: `${source}:${key}`,
      source,
      key,
      variable: unique,
      value,
      secret: looksSecret(key) || looksSecret(value),
    });
  };
  for (const [key, value] of Object.entries(stringRecord(stored['env']))) {
    add('env', key, value, key);
  }
  for (const [key, value] of Object.entries(stringRecord(stored['headers']))) {
    add('header', key, value, variableName(key));
  }
  remoteUrl(stored)?.searchParams.forEach((value, key) => {
    add('query', key, value, variableName(key));
  });
  return fields;
}

const AUTH_SCHEME = /^(Bearer|Basic|Token)\s+/i;

/** The hub config for a local server, with secret values replaced. */
export function mcpSubmissionConfig(
  stored: Record<string, unknown>,
  fields: readonly McpSubmissionField[],
): MarketplaceMcpConfig {
  const env: MarketplaceEnv[] = fields
    .filter((field) => field.source === 'env' || field.secret)
    .map((field) => ({
      name: field.variable,
      description:
        field.source === 'env'
          ? ''
          : `${field.source === 'header' ? 'Header' : 'URL parameter'} ${field.key}`,
      required: field.secret,
      secret: field.secret,
      ...(field.secret || !field.value ? {} : { default: field.value }),
    }));
  const placeholder = (field: McpSubmissionField) => `\${${field.variable}}`;
  const secretOf = (source: McpSubmissionField['source'], key: string) =>
    fields.find(
      (field) => field.source === source && field.key === key && field.secret,
    );

  const url = remoteUrl(stored);
  if (!url) {
    const args = Array.isArray(stored['args'])
      ? stored['args'].filter((arg): arg is string => typeof arg === 'string')
      : [];
    return {
      transport: 'stdio',
      command: typeof stored['command'] === 'string' ? stored['command'] : '',
      ...(args.length ? { args } : {}),
      env,
    };
  }
  const headers = Object.fromEntries(
    Object.entries(stringRecord(stored['headers'])).map(([key, value]) => {
      const field = secretOf('header', key);
      if (!field) return [key, value];
      const scheme = AUTH_SCHEME.exec(value)?.[0] ?? '';
      return [key, `${scheme}${placeholder(field)}`];
    }),
  );
  // URLSearchParams would percent-encode the placeholder braces.
  const query = [...url.searchParams.entries()]
    .map(([key, value]) => {
      const field = secretOf('query', key);
      return `${encodeURIComponent(key)}=${field ? placeholder(field) : encodeURIComponent(value)}`;
    })
    .join('&');
  url.search = '';
  return {
    transport: typeof stored['httpUrl'] === 'string' ? 'http' : 'sse',
    url: `${url.toString()}${query ? `?${query}` : ''}`,
    ...(Object.keys(headers).length ? { headers } : {}),
    env,
  };
}
