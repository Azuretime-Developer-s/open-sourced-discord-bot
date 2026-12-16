import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
  escapeMarkdown
} from 'discord.js';

const PAGE_SIZE = 5;
const MAX_CONTENT_LENGTH = 300;
const BUTTON_PREFIX = 'message-logs';

export const messageLogsCommandData = new SlashCommandBuilder()
  .setName('message-logs')
  .setDescription("Browse this server's recent message logs")
  .setDefaultMemberPermissions(PermissionFlagsBits.Administrator);

export function createNavigationRow(userId, page, pageCount) {
  const actions = [
    { action: 'first', label: 'First', disabled: page <= 1 },
    { action: 'previous', label: 'Previous', disabled: page <= 1 },
    { action: 'page', label: `${page} / ${pageCount}`, disabled: true },
    { action: 'next', label: 'Next', disabled: page >= pageCount },
    { action: 'last', label: 'Last', disabled: page >= pageCount }
  ];

  return new ActionRowBuilder().addComponents(
    actions.map(({ action, label, disabled }) =>
      new ButtonBuilder()
        .setCustomId(`${BUTTON_PREFIX}:${userId}:${page}:${action}`)
        .setLabel(label)
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(disabled)
    )
  );
}

function createLogEmbed(result) {
  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle('Message logs')
    .setDescription(
      result.total
        ? `Page ${result.page} of ${result.pageCount} | ${result.total} logged messages`
        : 'No messages have been logged in this server yet.'
    );

  for (const message of result.messages) {
    const channel = `<#${message.channel_id}>`;
    const date = new Date(message.created_at).toLocaleString('en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'UTC'
    });
    const content = escapeMarkdown(message.content || '[No text content]')
      .slice(0, MAX_CONTENT_LENGTH);
    const status = message.deleted_at ? ' | deleted' : message.edited_at ? ' | edited' : '';
    const attachmentNote = message.attachment_count
      ? ` | ${message.attachment_count} attachment(s)`
      : '';

    embed.addFields({
      name: `${escapeMarkdown(message.author_name)} | ${channel}${status}`,
      value: `${date} UTC${attachmentNote}\n${content}`
    });
  }

  return embed;
}

function createLogResponse(store, guildId, userId, page) {
  const result = store.getPage(guildId, page, PAGE_SIZE);
  return {
    embeds: [createLogEmbed(result)],
    components: [createNavigationRow(userId, result.page, result.pageCount)],
    allowedMentions: { parse: [] }
  };
}

export function createMessageLogsCommand(store) {
  return {
    data: messageLogsCommandData,

    async execute(interaction) {
      if (
        !interaction.inGuild() ||
        !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)
      ) {
        await interaction.reply({
          content: 'Only server administrators can view message logs.',
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      await interaction.reply({
        ...createLogResponse(store, interaction.guildId, interaction.user.id, 1),
        flags: MessageFlags.Ephemeral
      });
    }
  };
}

export async function handleMessageLogsButton(interaction, store, enabled = true) {
  const match = interaction.customId.match(
    /^message-logs:(\d{1,20}):(\d+):(first|previous|page|next|last)$/
  );
  if (!match) return false;

  if (!enabled) {
    await interaction.reply({
      content: 'Message logs are disabled in the bot configuration.',
      flags: MessageFlags.Ephemeral
    });
    return true;
  }

  const [, ownerId, pageValue, action] = match;
  if (interaction.user.id !== ownerId) {
    await interaction.reply({
      content: 'Only the administrator who opened these logs can use these buttons.',
      flags: MessageFlags.Ephemeral
    });
    return true;
  }

  if (
    !interaction.inGuild() ||
    !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)
  ) {
    await interaction.reply({
      content: 'Only server administrators can view message logs.',
      flags: MessageFlags.Ephemeral
    });
    return true;
  }

  const current = store.getPage(interaction.guildId, Number(pageValue), PAGE_SIZE);
  const destination = {
    first: 1,
    previous: current.page - 1,
    page: current.page,
    next: current.page + 1,
    last: current.pageCount
  }[action];

  await interaction.update(
    createLogResponse(store, interaction.guildId, interaction.user.id, destination)
  );
  return true;
}
