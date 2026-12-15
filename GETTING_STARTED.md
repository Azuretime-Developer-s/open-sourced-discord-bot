# Getting started

This guide covers installing Node.js and npm or Bun, configuring a Discord
application, and running the bot.

## Install Node.js and npm

The project requires Node.js 22 or newer. npm is included with the Node.js
installers.

### Windows

Download the Windows Installer (`.msi`) for your computer's architecture from
[nodejs.org](https://nodejs.org/en/download/), then run it with the default
options. Open a new PowerShell window and check:

```powershell
node --version
npm --version
```

### macOS with an Intel processor

Use [MacPorts](https://www.macports.org/install.php) for this guide's Intel
Mac setup. Install the MacPorts package that matches your macOS version, then
open terminal and run:

```sh
sudo port selfupdate
sudo port install nodejs22 npm10
node --version
npm --version
```

### macOS with Apple silicon

Download and install the macOS ARM64 package from
[nodejs.org](https://nodejs.org/en/download/). Open a new terminal window and
verify `node --version` and `npm --version`

### Linux

Use your distribution's package manager if it provides Node.js 22 or newer
and npm. Check the installed version; some distributions ship an older
release.

Otherwise, install [nvm](https://github.com/nvm-sh/nvm), which works on most
Linux distributions and provides Node.js with npm:

```sh
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash
```

Close and reopen the terminal to refresh source, then run:

```sh
nvm install 22
nvm use 22
node --version
npm --version
```

## Install Bun (optional)

Bun can install packages and run the bot instead of Node.js and npm.

On macOS (Intel or Apple silicon) and Linux, use the
[official installer](https://bun.com/docs/installation):

```sh
curl -fsSL https://bun.com/install | bash
```

On Linux, install `unzip` first if your distribution doesn't already have it.
Open a new terminal and check `bun --version`.

On Windows, download the matching x64 or ARM64 archive from Bun's
[official releases](https://github.com/oven-sh/bun/releases/latest), extract
`bun.exe`, and add its folder to `PATH`. Check the installation in a new
PowerShell window:

```powershell
bun --version
```

## Create and configure the Discord bot

1. In the [Discord Developer Portal](https://discord.com/developers/applications),
   create an application and add a bot user.
2. Copy the bot token from the **Bot** page and the application ID from
   **General Information**. Keep the token private. If it is exposed, reset it
   in the Developer Portal.
3. In the bot's **Bot** settings, enable **Message Content Intent**. The bot
   needs it to log message text and remove messages from muted users.
4. Invite the bot with the `bot` and `applications.commands` scopes. Grant only
   the permissions it needs: View Channels, Read Message History, Send
   Messages, Embed Links, Manage Messages, Kick Members, Ban Members, and
   Moderate Members. The bot's role must be above members it moderates.

## Install and run

From the project directory, create a local environment file:

```sh
cp .env.example .env
```

On Windows PowerShell, use:

```powershell
Copy-Item .env.example .env
```

Edit `.env` and set `DISCORD_TOKEN` and `DISCORD_CLIENT_ID`. `DISCORD_GUILD_ID`
is optional. Set it to a test server ID to register commands there first;
remove it to register global commands.

Install dependencies with one package manager:

```sh
npm install
```

Or with Bun:

```sh
bun install
```

Register the slash commands. This is separate from starting the bot:

```sh
npm run deploy-commands
```

With Bun:

```sh
bun run deploy-commands:bun
```

Then start it:

```sh
npm start
```

With Bun:

```sh
bun run start:bun
```

Keep the process running while the bot is in use. Guild commands usually
appear quickly. Global commands can take up to an hour to propagate.

## Run tests

```sh
npm test
```

Or:

```sh
bun test
```

These tests use local mocks; they do not register commands or moderate users
on a live server.

## Quick Troubleshooting

- **A command doesn't appear:** Run the registration command again, fully quit and reopen Discord. Confirm
  the application ID and token belong to the same application. If
  `DISCORD_GUILD_ID` is set, check that server else it won't work on other servers
- **Message logging or mute deletion doesn't work:** Confirm Message Content
  Intent is enabled in the Developer Portal and the bot can read and manage
  messages in the channel
- **A moderation action fails:** Check the bot's permissions and role position,
  plus if that user has higher role or actually an admin
- **The bot cannot start:** Check that `.env` exists and both required
  variables are set
