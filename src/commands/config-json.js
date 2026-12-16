import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import { saveBotConfig, validateBotConfig } from '../config.js';

export const configJsonCommandData = new SlashCommandBuilder()
  .setName('configjson')
  .setDescription('Replace the bot configuration with validated JSON')
  .addStringOption(option =>
    option
      .setName('json')
      .setDescription('The complete config.json contents')
      .setMaxLength(6000)
      .setRequired(true)
  );

export function createConfigJsonCommand(config, persistConfig = saveBotConfig) {
  return {
    data: configJsonCommandData,

    async execute(interaction) {
      if (!config.botOwnerId || interaction.user.id !== config.botOwnerId) {
        await interaction.reply({
          content: 'Only the configured bot owner can change the configuration.',
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      let updatedConfig;
      try {
        const input = interaction.options.getString('json', true);
        if (input.length > 6000) {
          throw new Error('The JSON input must be at most 6000 characters.');
        }
        updatedConfig = validateBotConfig(JSON.parse(input));
      } catch (error) {
        await interaction.reply({
          content: `Invalid configuration: ${error.message}`,
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      try {
        persistConfig(updatedConfig);
      } catch (error) {
        console.error('Could not save config.json through /configjson:', error);
        await interaction.reply({
          content: 'Could not save config.json. Check the bot server logs.',
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      await interaction.reply({
        content: 'Configuration saved. Restart the bot and redeploy commands to apply the changes.',
        flags: MessageFlags.Ephemeral
      });
    }
  };
}
