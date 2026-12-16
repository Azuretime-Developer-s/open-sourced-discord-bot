# Getting started

Follow these steps to clone the project, install a JavaScript runtime, set up
your Discord application, and run the bot

## 1. Clone the repository

Install Git if it isn't already available. See the official
[Git downloads](https://git-scm.com/downloads) for Windows, macOS, and Linux.
Then open a terminal and clone the project:

```sh
git clone https://github.com/Azuretime-Developer-s/open-sourced-discord-bot.git
cd open-sourced-discord-bot
```

Create local config files from the checked-in templates:

```sh
cp .env.example .env
cp config.example.json config.json
```

On Windows PowerShell, use:

```powershell
Copy-Item .env.example .env
Copy-Item config.example.json config.json
```

Both local files are ignored by Git. Never commit your token or populated
owner/staff IDs.

## 2. Install Node.js and npm

The project requires Node.js 22 or newer. npm is included with the Node.js
installers.

### Windows

Download the Windows Installer (`.msi`) for your computer's architecture from
[nodejs.org](https://nodejs.org/en/download/) and run it. Open a new
PowerShell window:

```powershell
node --version
npm --version
```

### macOS with an Intel processor

This guide uses [MacPorts](https://www.macports.org/install.php) for Intel
Macs. Install the MacPorts package that matches your macOS version, then run:

```sh
sudo port selfupdate
sudo port install nodejs22 npm10
node --version
npm --version
```

### macOS with Apple silicon

Download and install the macOS ARM64 package from
[nodejs.org](https://nodejs.org/en/download/). Open a new Terminal window and
verify:

```sh
node --version
npm --version
```

### Linux

Use your distribution's package manager if it provides Node.js 22 or newer
with npm. Otherwise, [nvm](https://github.com/nvm-sh/nvm) can install Node.js
and npm on most Linux distributions:

```sh
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash
```

Open a new terminal, then run:

```sh
nvm install 22
nvm use 22
node --version
npm --version
```

## 3. Or install Bun

Bun can install packages and run the bot instead of Node.js and npm.

On macOS (Intel or Apple silicon) and Linux, use the
[official installer](https://bun.com/docs/installation):

```sh
curl -fsSL https://bun.com/install | bash
```

Linux may need the `unzip` package first. Open a new terminal and check
`bun --version`.

On Windows, download the matching x64 or ARM64 archive from Bun's
[official releases](https://github.com/oven-sh/bun/releases/latest), extract
`bun.exe`, and add its folder to `PATH`. Verify in a new PowerShell window:

```powershell
bun --version
```

## 4. Set up your Discord application

1. In the [Discord Developer Portal](https://discord.com/developers/applications),
   create an application and add a bot user.
2. Copy the bot token from the **Bot** page and the application ID from
   **General Information**. Put them in `.env` as `DISCORD_TOKEN` and
   `DISCORD_CLIENT_ID`. Keep the token private; reset it if it is exposed.
3. In the bot's **Bot** settings, enable **Message Content Intent**. The bot
   uses it for message logs, mute handling, and mention reports.
4. Invite the bot with the `bot` and `applications.commands` scopes. Grant the
   permissions it needs: View Channels, Read Message History, Send Messages,
   Embed Links, Manage Messages, Kick Members, Ban Members, and Moderate
   Members. Put the bot's role above members it needs to moderate.

`DISCORD_GUILD_ID` is optional. Set it in `.env` to register commands in a
test server first; remove it to register global commands.

## 5. Configure the bot

Edit your local `config.json`. Each entry under `features` uses the source
command or feature name, such as `message-logs`, `configjson`, or
`mentiontodm`. Set a value to `false` to disable it.

`/configjson` is unavailable until `botOwnerId` contains the bot operator's
Discord user ID. Add that ID manually once, then register commands. The
configured bot owner is the only person who can use `/configjson`; this is
separate from a server's owner. `@bot !owner ...` requests go to the owner of
the server where the message was sent.

The `mentiontodm` feature is off by default. To enable it, add moderator or
administrator user IDs to `reportRecipientIds` and set
`features.mentiontodm` to `true`. Regular reports go to the first configured
recipient who can receive a DM. Owner requests go only to that server's owner.
The default cooldowns are one regular report per user per server every two
hours, and one owner-support request per user across servers every 30 days.
The settings are `reportCooldownSeconds` and `ownerSupportCooldownDays`.

## 6. Install dependencies and run

Choose one package manager:

```sh
npm install
```

Or:

```sh
bun install
```

Register slash commands. This step contacts Discord and is separate from
starting the bot:

```sh
npm run deploy-commands
```

With Bun:

```sh
bun run deploy-commands:bun
```

Start the bot:

```sh
npm start
```

With Bun:

```sh
bun run start:bun
```

Keep the process running while the bot is in use. Guild commands usually
appear quickly. Global commands can take up to an hour to propagate.

After changing slash-command feature toggles, register commands again. After
changing `config.json`, restart the bot. `/configjson` saves the file but does
not reload the running process.

## Data management

The bot writes message logs onto a `*.sqlite` file that you can edit and manage; The bot edit and check the config under `config.json`

## Run tests

```sh
npm test
```

Or:

```sh
bun test
```

Tests use local mocks; they do not register commands or moderate users on a
live server.

## Troubleshooting

- **A command doesn't appear:** Run the registration command again. Confirm
  the application ID and token belong to the same application. If
  `DISCORD_GUILD_ID` is set, check that server. Global commands can take time
  to appear.
- **`/configjson` or a command is missing!** For /configjson: Set `botOwnerId` in local `config.json`, then
  restart the bot and register commands again.
  
  *For any another commands, run register commands then fully quit and restart your Discord client.*
- **Logging, mute handling, or mention reports don't work:** Confirm Message
  Content Intent is enabled and the bot can read and manage messages in the
  channel.
- **A moderation action fails:** Check the bot's permissions and role position, plus if that user has higher role or actually an admin.
- **The bot cannot start:** Check that `.env` and `config.json` exist and that
  the required values are set.
