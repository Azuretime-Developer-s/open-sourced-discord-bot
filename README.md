<img src="img/1.png" alt="Screenshot" width="70">

# open-sourced-discord-bot

A small Discord.js bot for people who wants to quickly start and experiment it; The reason it's open source? I like to, whatchu gonna do?

## Quick start

You'll need Node.js 22 or newer with npm, or [Bun](https://bun.com/). To quickly set up the bot:

1. Copy `.env.example` to `.env` and set `DISCORD_TOKEN` and
   `DISCORD_CLIENT_ID`.
2. Install dependencies with `npm install` or `bun install`.
3. Register commands, then start the bot:

   ```sh
   npm run deploy-commands
   npm start
   ```

   *or with Bun, use `bun run deploy-commands:bun` and `bun run start:bun`.*

See [GETTING_STARTED.md](./GETTING_STARTED.md) for platform-specific setup,
Discord permissions, and troubleshooting.
For changes, see [CONTRIBUTING.md](./CONTRIBUTING.md); [AGENTS.md](./AGENTS.md)
to contribute or developing with AI agents.

## Commands

- `/ping` shows latency and host details
- `/print` replies with the text you entered
- `/message-logs` opens a message logs (available for roles with Administrator permission)
- `/ban`, `/unban`, `/kick`, `/timeout`, `/mute`, `/unmute`, and `/purge`
  provide server moderation. Network bans are available to administrators (or not)

Note for `/message-logs`: to manage the logs, it should be under data/*.sqlite (else no if not created)

## Repo layout

```text
src/
  commands/              Slash command handlers and their tests
  config.js              Environment variable checks
  deploy-commands.js     Registers slash commands with Discord
  index.js               Bot startup and event wiring
  message-log-store.js   Local SQLite storage
  moderation-lifecycle.js Timed mutes and ban reconciliation
data/                    Runtime database; do not commit
```

## License

This repository is published under the MIT License
