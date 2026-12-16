# Contributing

Thanks for helping improve `open-sourced-discord-bot`. For setup instructions,
see [GETTING_STARTED.md](./GETTING_STARTED.md).

## Before you start

For a larger change, open an issue first so the scope can be discussed. Small
fixes and documentation improvements can go straight to a pull request.

Keep changes focused. Add or update tests when behavior changes, and update
the relevant documentation when a command or setup step changes.
If you add or rename a slash command, update the matching feature key in
`config.json` and `src/config.js`.
Keep `/configjson` owner-only, validate submitted JSON before writing it,
and keep report recipients and cooldowns configurable without adding new
Discord intents unless they are needed.

## Local development

1. Fork and clone the repository.
2. Install Node.js 22+ with npm or install Bun.
3. Copy `.env.example` to `.env` and configure a test Discord application.
4. Install dependencies with `npm install` or `bun install`.
5. Run the tests with `npm test` or `bun test`.

Tests should use mocks or a dedicated test server. Don't run moderation
commands against a real community as part of a test. Registering slash
commands contacts Discord and changes the application's commands; only run
that step with your own test application.

## Keep your local data private

Never commit `.env`, bot tokens, message logs, moderation records, or other
server data. The local database is created under `data/` and is ignored by
Git. If a token is exposed, reset it in the Discord Developer Portal.
Keep real bot-owner and report-recipient IDs out of public commits.

Use parameterized SQL for database operations. Treat command input and
message text as untrusted; suppress mentions when echoing user text. Keep
permission checks in the command handler, not just in the Discord command
definition.

## Pull requests

Before opening a pull request:

- Run the relevant tests.
- Describe the behavior change and how you checked it.
- Include screenshots only when they help explain a user-facing change.
- Check that no secrets, local databases, or unrelated files are included.

This repository is published under the MIT License.
