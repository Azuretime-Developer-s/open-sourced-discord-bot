# Notes for AI coding agents

## Project

`open-sourced-discord-bot` is a JavaScript ES-module bot built with Discord.js.
It runs on Node.js 22+ or Bun. It uses `better-sqlite3` for local storage and
`dotenv` for local configuration.

The bot connects to Discord through the gateway. Slash-command definitions
are registered separately with Discord's REST API. Message events feed the
SQLite log and mute handler; a periodic lifecycle task expires mutes and bans
and reconciles network bans.

## Code map

- `src/index.js`: client intents, event handlers, command dispatch, and
  application startup.
- `src/config.js`: required environment variable validation.
- `src/deploy-commands.js`: serializes and registers slash commands.
- `src/commands/`: slash-command definitions and handlers. `moderation.js`
  contains moderation commands; `message-logs.js` owns the private paginated
  log view.
- `src/message-log-store.js`: SQLite schema and parameterized reads/writes.
- `src/moderation-lifecycle.js`: timed mute and ban expiry, retries, and
  network-ban reconciliation.
- `src/**/*.test.js`: unit tests using local fakes and mocks.
- `data/message-logs.sqlite`: runtime data; never commit or inspect real
  message contents during routine development.

When adding a command, update both the runtime command collection in
`src/index.js` and the registration list in `src/deploy-commands.js`. Keep
command data and handlers together when that matches the existing patterns.

## Change safely

- Keep changes narrow and follow the existing ES-module style.
- Check authorization in the handler for every sensitive action. Do not rely
  only on Discord's displayed command permissions. For member moderation,
  enforce both moderator and bot role hierarchy before taking action.
- Preserve the administrator-only gate for network bans and private message
  log access.
- Use parameterized SQL. Do not build SQL from command text.
- Treat user text as untrusted. When echoing it, disable mention parsing; when
  displaying it in embeds, escape formatting and constrain field sizes.
- Never add tokens or real server data to source, tests, documentation, or
  logs. `.env` and the SQLite database are local-only.
- Message logging is persistent and has no automatic retention today. Any
  change to what is collected, who can view it, or how long it is retained
  needs a clear user-facing explanation.
- Do not contact Discord, register commands, or perform moderation actions
  during automated tests. Use mocks.
- Do not run deployment or destructive commands unless the user specifically
  asks and the target application or server is a test environment.

## Checks

Run the existing test suite with `npm test` or `bun test`. Update focused
tests for behavior changes. Review `GETTING_STARTED.md` when setup or
permissions change, and `README.md` when the quick-start or command overview
changes.
