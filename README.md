<img src="img/1.png" alt="open-sourced-discord-bot banner" width="70">

# open-sourced-discord-bot

A small Discord.js bot for people who wants to quickly start and experiment it; The reason it's open source? I like to, whatchu gonna do?

## Quick run

You need Git and either Node.js 22+ with npm or Bun; else it won't work

```sh
git clone https://github.com/Azuretime-Developer-s/open-sourced-discord-bot.git
cd open-sourced-discord-bot
cp .env.example .env
cp config.example.json config.json
```

Add your Discord bot token and application ID to `.env`. Install the dependencies
and register the slash commands (optional, if commands didn't show):

```sh
npm install
npm run deploy-commands
npm start
```

*With Bun, use `bun install`, `bun run deploy-commands:bun`, and
`bun run start:bun` to start the bot*

See [GETTING_STARTED.md](./GETTING_STARTED.md) for getting to use this bot and quick troubleshooting. See
[CONTRIBUTING.md](./CONTRIBUTING.md) to contribute onto this project

## Commands
``` text
/ping          << shows latency and host details (to flex pc)
/print         << replies with the text you entered
/message-logs  << opens a message logs (available for roles with Administrator permission)
/configjson    << lets the configured bot owner update `config.json`.
/ban, /unban, /kick, /timeout, /mute, /unmute, and /purge
^^^ moderation tools
```

## Project layout

```text
src/
  commands/              Slash command handlers
  config.js              Environment and JSON config validation
  deploy-commands.js     Registers enabled slash commands
  index.js               Bot startup and event handlers
  message-log-store.js   Local SQLite storage
  moderation-lifecycle.js Timed mute and ban handling
  mention-to-dm.js        Mention reports and owner support
config.example.json      Safe local-config template
data/                    Runtime database; do not commit
```

## License

This repository is published under the MIT License. See [License](./LICENSE)
