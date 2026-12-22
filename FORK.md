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
notarization and updater-manifest scripts) and `scripts/tests` (meta-tests of
upstream CI).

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
