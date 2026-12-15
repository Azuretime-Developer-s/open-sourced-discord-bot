import { MessageFlags, SlashCommandBuilder } from 'discord.js';

export const printCommand = {
  data: new SlashCommandBuilder()
    .setName('print')
    .setDescription('Echo text as a message')
    .addStringOption(option =>
      option
        .setName('text')
        .setDescription('Text to print')
        .setRequired(true)
        .setMaxLength(2000)
    ),

  async execute(interaction) {
    const text = interaction.options.getString('text', true);
    await interaction.reply({
      content: text,
      allowedMentions: { parse: [] },
      flags: MessageFlags.SuppressEmbeds
    });
  }
};
