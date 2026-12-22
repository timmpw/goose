# Contributing to 10Router

10Router is a corporate fork of [qwen-code](https://github.com/QwenLM/qwen-code)
(Apache-2.0). Read [FORK.md](FORK.md) first: it lists what the fork removes,
the rules for upstream syncs and the purge gate.

## Setup

```bash
corepack enable
pnpm install
pnpm run build
```

Node.js 22 or newer is required. The desktop app (`packages/desktop`) is a
Tauri 2 project with its own `package-lock.json`; it needs a Rust toolchain
that supports edition 2024.

## Before opening a pull request

```bash
pnpm run typecheck
pnpm run lint
node scripts/10r/purge-gate.mjs --source
```

- Keep changes small and on topic; target the `10router-qwen` branch.
- Never reintroduce vendor clouds, telemetry or self-update code. If the purge
  gate flags something legitimate, add a narrow entry to `.purge-allow` with
  a reason.
- Keep upstream license headers intact.

## Syncing with upstream

Merge an upstream release tag into `10router-qwen` (rerere enabled), rerun the
purge gate on sources and on the built bundle, and resolve every finding.
