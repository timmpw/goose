# 10Router fork of Qwen Code

Upstream: https://github.com/QwenLM/qwen-code
Base: tag `v0.31.0` (`32afa1eea901c401036df6ab9f9acadd50e1babc`)
Branch: `10router-qwen` in `timmpw/goose`

## Rules

- Hard-delete modules that can reach a vendor cloud; do not leave them behind flags.
- Keep internal identifiers (`@qwen-code/*` package names, `QWEN_*` env vars,
  the `qwen serve listening on` handshake). Change only user-visible values.
- Put fork-only code in new files where possible; keep edits to large upstream
  files (`web-shell/client/App.tsx`, `settingsSchema.ts`) small.
- Keep upstream license headers. `NOTICE` lists our modifications.
- `scripts/10r/purge-gate.mjs` must pass on source and bundle before every release.

## Removed from upstream

Packages: `harness/*`, `qwen`, `qwen-live`, `live-host`, `mobile-mcp`,
`mobile-shell`, `sdk-python`, `sdk-java`, `managed-agent-server`, channels
`aone`, `dingtalk`, `dws`, `feishu`, `msteams`, `plugin-example`, `qqbot`,
`wecom`, `weixin`.

Tooling: every upstream GitHub workflow, `.github/scripts` (except the desktop
notarization and updater-manifest scripts), `scripts/tests` (meta-tests of
upstream CI), the `verify-pr` VM/sandbox tooling (Aliyun sandbox), OSS upload
and changelog scripts, `scripts/ci/ephemeral-runner`.

Features: Qwen OAuth and subscription, DashScope/ModelStudio/ModelScope and
Gemini/Vertex clients, all third-party provider presets, usage statistics (ARMS
RUM), cua-driver PostHog telemetry (`telemetry.rs` is an inert stub), npm and
standalone self-update, models.dev catalog refresh, web search, DashScope
voice/omni/OSS uploads, Live Voice, Aone review, `qwen batch`, remote extension
sources, CDN assets.

## Purge gate

`node scripts/10r/purge-gate.mjs [--source|--bundle] [--json]`

- Vendor-cloud hosts (Alibaba, Qwen, Google APIs, analytics SDKs) are forbidden
  anywhere. Third-party model gateways are forbidden only as URLs; hostname
  comparisons in wire-compat code are fine.
- The source scan skips comments and test/fixture files; the bundle scan has no
  such exemptions and is the real egress check.
- `.purge-allow` holds narrow exceptions (`<path regex> :: <line regex> # reason`);
  entries that stop matching fail the gate.

## Known leftovers

- The managed/hosted runtime under `packages/cli/src/serve/managed-*` and
  `hosted-*` (~120k lines) is kept. It only connects to a URL the operator
  passes via `--experimental-managed-*` flags and has no vendor endpoints.
  Candidate for removal.
- Legacy `AuthType` values (`qwen-oauth`, `qwen-subscription`) and the OpenAI
  wire pipelines stay as inert code so upstream merges stay tractable; the
  content generator only constructs the Anthropic-protocol hub client.

## Syncing with upstream

```bash
git fetch upstream --tags
git merge vX.Y.Z            # merge, do not rebase; rerere is enabled
# modify/delete conflicts on removed files: git rm them again
pnpm install && npm run build && npm run typecheck
node scripts/10r/purge-gate.mjs
```

Upstream adds new providers, channels and network features regularly; the purge
gate is what catches them.
