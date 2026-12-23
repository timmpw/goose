# Signing in

10Router has a single sign-in method: a 10Router API key.

- Create the key in the cabinet at <https://10r.sokolov.io>. It starts with
  `10r_`.
- Enter it when 10Router asks on first start, or later with `/auth`.
- Alternatively set it in the environment: `export TENROUTER_API_KEY=10r_...`.
  The environment variable wins over the saved key.

The key is validated against the hub's `/v1/models`. Typical errors:

| Message       | What to do                                                                              |
| ------------- | --------------------------------------------------------------------------------------- |
| Invalid key   | Check that you copied the whole key; create a new one in the cabinet if it was revoked. |
| Network error | Check VPN/proxy access to `10r.sokolov.io`.                                             |
| Server error  | The hub is unavailable; retry later or contact the 10Router team.                       |

The key is stored only in user settings (`~/.10router/settings.json`, file mode
0600), never in workspace settings.
