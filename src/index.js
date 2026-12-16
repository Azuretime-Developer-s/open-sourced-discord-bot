import {
  Client,
  Collection,
  Events,
  GatewayIntentBits,
  MessageFlags,
  Partials
} from 'discord.js';
import { createMessageLogsCommand, handleMessageLogsButton } from './commands/message-logs.js';
import { createModerationCommands } from './commands/moderation.js';
import { pingCommand } from './commands/ping.js';
import { printCommand } from './commands/print.js';
import { configJsonCommandData, createConfigJsonCommand } from './commands/config-json.js';
import { isFeatureEnabled, loadBotConfig, requireEnv } from './config.js';
import { openMessageLogStore } from './message-log-store.js';
import { createModerationLifecycle } from './moderation-lifecycle.js';
import { createMentionToDmHandler } from './mention-to-dm.js';

const botConfig = loadBotConfig();
if (
  isFeatureEnabled(botConfig, 'mentiontodm') &&
  botConfig.reportRecipientIds.length === 0
) {
  console.warn('mentiontodm is enabled, but reportRecipientIds is empty; regular reports will not be forwarded.');
}
const messageLogStore = openMessageLogStore();
const messageLogsCommand = createMessageLogsCommand(messageLogStore);
const configJsonCommand = createConfigJsonCommand(botConfig);
const moderationCommands = createModerationCommands(messageLogStore, botConfig);

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ],
  partials: [Partials.Message]
});

const allCommands = [
  [pingCommand.data.name, pingCommand],
  [printCommand.data.name, printCommand],
  [messageLogsCommand.data.name, messageLogsCommand],
  [configJsonCommand.data.name, configJsonCommand],
  ...moderationCommands.map(command => [command.data.name, command])
];
client.commands = new Collection(
  allCommands.filter(([name]) => isFeatureEnabled(botConfig, name))
);
const moderationLifecycle = createModerationLifecycle(client, messageLogStore);
const mentionToDmHandler = createMentionToDmHandler(client, messageLogStore, botConfig);

function reportInteractionError(interaction, error) {
  const commandName = interaction.isChatInputCommand()
    ? `/${interaction.commandName}`
    : 'message log navigation';
  console.error(`${commandName} failed:`, error);

  const response = {
    content: 'The request failed. Please try again later.',
    embeds: [],
    components: []
  };

  const sendError = async () => {
    if (interaction.deferred || interaction.replied) {
      await interaction.editReply(response);
    } else {
      await interaction.reply({ ...response, flags: MessageFlags.Ephemeral });
    }
  };

  return sendError().catch(responseError => {
    console.error(`Could not send an error response for ${commandName}:`, responseError);
  });
}

client.once(Events.ClientReady, readyClient => {
  console.log(`Logged in as ${readyClient.user.tag}`);
  moderationLifecycle.start();
});

client.on(Events.GuildCreate, guild => {
  void moderationLifecycle.applyNetworkBansToGuild(guild).catch(error => {
    console.error(`Could not apply active network bans in guild ${guild.id}:`, error);
  });
});

client.on(Events.InteractionCreate, async interaction => {
  try {
    if (interaction.isButton()) {
      await handleMessageLogsButton(
        interaction,
        messageLogStore,
        isFeatureEnabled(botConfig, 'message-logs')
      );
      return;
    }

    if (!interaction.isChatInputCommand()) return;

    const command = client.commands.get(interaction.commandName);
    if (!command) {
      if (Object.hasOwn(botConfig.features, interaction.commandName)) {
        await interaction.reply({
          content: 'This command is disabled in the bot configuration.',
          flags: MessageFlags.Ephemeral
        });
      }
      return;
    }
    await command.execute(interaction);
  } catch (error) {
    await reportInteractionError(interaction, error);
  }
});

function logDatabaseError(action, error) {
  console.error(`Could not ${action} in the message log database:`, error);
}

client.on(Events.MessageCreate, async message => {
  if (!message.guildId || !message.author || message.author.bot || message.webhookId) return;

  try {
    if (await mentionToDmHandler.handleMessageCreate(message)) return;
  } catch (error) {
    console.error(`Could not process a mention-to-DM message in guild ${message.guildId}:`, error);
  }

  if (isFeatureEnabled(botConfig, 'message-logs')) {
    try {
      messageLogStore.recordMessage(message);
    } catch (error) {
      logDatabaseError('record a message', error);
    }
  }

  try {
    await moderationLifecycle.handleMessageCreate(message);
  } catch (error) {
    console.error(`Could not process mute state for a message in guild ${message.guildId}:`, error);
  }
});

client.on(Events.MessageUpdate, (_oldMessage, newMessage) => {
  if (!newMessage.guildId || !isFeatureEnabled(botConfig, 'message-logs')) return;

  try {
    messageLogStore.updateMessage(newMessage);
  } catch (error) {
    logDatabaseError('update a message', error);
  }
});

client.on(Events.MessageDelete, message => {
  if (!message.guildId || !isFeatureEnabled(botConfig, 'message-logs')) return;

  try {
    messageLogStore.markMessageDeleted(message.id, message.guildId);
  } catch (error) {
    logDatabaseError('mark a message deleted', error);
  }
});

client.on('messageDeleteBulk', messages => {
  if (!isFeatureEnabled(botConfig, 'message-logs')) return;

  try {
    const deletedMessages = [...messages.values()].map(({ id, guildId }) => ({ id, guildId }));
    messageLogStore.markMessagesDeleted(deletedMessages);
  } catch (error) {
    logDatabaseError('mark messages deleted', error);
  }
});

client.on(Events.Error, error => {
  console.error('Discord client error:', error);
});

process.once('exit', () => messageLogStore.close());

await client.login(requireEnv('DISCORD_TOKEN'));
