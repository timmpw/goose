# Quickstart

1. Create an API key in the 10Router cabinet: <https://10r.sokolov.io>. Keys
   start with `10r_`.
2. Start the agent in your project folder:

   ```bash
   cd my-project
   10router
   ```

3. Paste the key when asked. It is checked against the hub and saved in your
   user settings (`~/.10router/settings.json`, readable only by you).
4. Ask for something, for example: "explain the structure of this project" or
   "add a unit test for the parser".

Useful commands inside a session: `/help`, `/model` (pick a hub model),
`/auth` (change the key), `/memory`, `/mcp`, `/settings`.

Prefer the browser? Run `10router serve` and open the printed address, or use
the 10Router desktop app.
