import { REST, Routes } from 'discord.js';
import { messageLogsCommandData } from './commands/message-logs.js';
import { moderationCommandData } from './commands/moderation.js';
import { pingCommand } from './commands/ping.js';
import { printCommand } from './commands/print.js';
import { configJsonCommandData } from './commands/config-json.js';
import { isFeatureEnabled, loadBotConfig, requireEnv } from './config.js';

const botConfig = loadBotConfig();
const clientId = requireEnv('DISCORD_CLIENT_ID');
const token = requireEnv('DISCORD_TOKEN');
const guildId = process.env.DISCORD_GUILD_ID?.trim();
const route = guildId
  ? Routes.applicationGuildCommands(clientId, guildId)
  : Routes.applicationCommands(clientId);

const rest = new REST({ version: '10' }).setToken(token);
const commands = [
  pingCommand.data,
  printCommand.data,
  messageLogsCommandData,
  configJsonCommandData,
  ...moderationCommandData
]
  .filter(command => isFeatureEnabled(botConfig, command.name))
  .map(command => command.toJSON());

await rest.put(route, { body: commands });
console.log(
  `Registered ${commands.length} enabled slash commands ${guildId ? `to guild ${guildId}` : 'globally'}.`
);
