# 10Router

The corporate AI coding agent for the terminal, the desktop and the browser.
All model traffic goes to one place: the 10Router hub at
<https://10r.sokolov.io>.

10Router is a fork of [qwen-code](https://github.com/QwenLM/qwen-code)
(Apache-2.0) with every vendor cloud integration removed: no Qwen OAuth or
subscription, no DashScope/Alibaba Cloud, no Gemini/Vertex, no third-party
provider presets, no usage telemetry and no self-updater. See
[FORK.md](FORK.md) for the full list and [NOTICE](NOTICE) for attribution.

## Sign in

1. Open the hub cabinet at <https://10r.sokolov.io> and create an API key. Keys
   start with `10r_`.
2. Start 10Router and paste the key when asked, or set it in your shell:

   ```bash
   export TENROUTER_API_KEY=10r_...
   ```

The key is checked against the hub's `/v1/models` and stored only in your user
settings (file mode 0600). The model list always comes from the hub.

## Desktop app

Signed and notarized macOS builds (Apple silicon and Intel) and a Windows
installer are published on the
[releases page](https://github.com/timmpw/goose/releases?q=10router-v). The app
updates itself from the same releases.

## Building from source

```bash
corepack enable
pnpm install
pnpm run build
pnpm run start
```

Node.js 22 or newer is required. See [CONTRIBUTING.md](CONTRIBUTING.md) for the
checks to run before sending a change.

## Capabilities

The agent features of the upstream project are kept: skills, subagents, MCP
servers, memory, hooks, plan mode, the web UI (`serve`), the VS Code companion
and the Chrome extension. Anything that contacted a vendor service was removed
rather than disabled.

## License

Apache-2.0. Upstream copyright notices are preserved in the source files.
