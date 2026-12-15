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

## Azurewrath Features (Milestone IV Azure bots only)

This bot adds a flavour-only command set about **Azurewrath / Azure / Aspen** from FORSAKEN.
No real grab / ban / kick - info, quotes, and lore only.

### Slash Commands

| Command | Description |
|---|---|
| `/quote` | Random verified quote from the wiki |
| `/abilities` | List all Azure + Golem abilities |
| `/perforating` | M1 - 22 HP, 1.8s, +1 dmg / Atropa stack |
| `/seeker` | Seeker Bulb - 12s, 4 HP / shot, Atropa I |
| `/stigmatize` | Stigmatize Vine - 15s, 12 HP, snare ~5s, Atropa III |
| `/enstrangle` | Enstrangle - 25s, 10 grab + 5 throw |
| `/golem` | Inflorescence - 15 Oblation, Golem 45s, swap 2.5s |
| `/pummeling` | Golem M1 - 2.4s, 26 HP |
| `/blooming` | Golem AoE - 7s, up to 35 HP, knock down |
| `/unearthing` | Golem shockwave - 16s, 15 HP, fissure slows 70% / 8s |

### Lore

- **Real name:** Aspen
- **Full name:** Azurewrath
- **Title:** The Sinbearer of Wrath
- **8th Killer** in FORSAKEN, costs $2,000
- **HP:** 1500 | **Walk:** 9.25 | **Run:** 27.25
- **Voiced by:** LumiNovaVA
- **Source:** [forsaken.wiki/Azure](https://forsaken.wiki/Azure)

> Aspen was the botanist of the Family Home for The Reborn. Stabbed in the back by Two Time in the forest. Phosphorus turned his corpse into Azurewrath.

### Quotes

All quotes in `/quote` are **exact transcripts from the Voicelines table on forsaken.wiki**.
No paraphrasing, no combining, no invented quotes.

Examples:
- `Lament, mourn and despair.`
- `From the depths, I ARISE AGAIN!`
- `You will all pay in blood, TEN FOLD!`
- `I HATE YOU, I HATE YOU, I HATE YOU!`
- `You chose the Spawn. Never me.`

### Passives / Mechanics

- **Atropic:** Plants inflict Atropa, max 6 stacks. Perforating a target with Atropa grants Oblation = stack count, then clears Atropa.
- **Echolocation:** Plants trigger on sound, revealing survivor aura for 3s.
- **Senescence:** Disarmed plants wither for 30s. Newly grown plants are Blooming for 40s and cannot be disarmed.
- **Golem:** Cannot be stunned, takes no damage, -50% debuffs. No Oblation gain while Golem exists.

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
