import { escapeMarkdown } from 'discord.js';
import { isFeatureEnabled } from './config.js';

const OWNER_REQUEST_PREFIX = /^(?:!owner|\/owner)(?=\s|$)\s*/i;
const MAX_FORWARDED_TEXT_LENGTH = 1200;

function formatDuration(milliseconds) {
  const totalMinutes = Math.ceil(milliseconds / 60_000);
  if (totalMinutes >= 24 * 60) {
    return `${Math.ceil(totalMinutes / (24 * 60))} day(s)`;
  }
  if (totalMinutes >= 60) {
    return `${Math.ceil(totalMinutes / 60)} hour(s)`;
  }
  return `${Math.max(1, totalMinutes)} minute(s)`;
}

function createReportNotice(message, text, isOwnerRequest) {
  const title = isOwnerRequest ? 'Owner support request' : 'Community report';
  const guildName = escapeMarkdown(message.guild.name);
  const channelName = escapeMarkdown(message.channel?.name ?? message.channelId);
  const reporterName = escapeMarkdown(message.author.tag ?? message.author.username);
  const reportText = escapeMarkdown(text).slice(0, MAX_FORWARDED_TEXT_LENGTH);

  return [
    title,
    `Server: ${guildName} (${message.guildId})`,
    `Channel: #${channelName} (${message.channelId})`,
    `From: ${reporterName} (${message.author.id})`,
    '',
    reportText
  ].join('\n');
}

export function createMentionToDmHandler(client, store, config) {
  async function sendDirectMessage(userId, content, guildId) {
    try {
      const user = await client.users.fetch(userId);
      await user.send({
        content,
        allowedMentions: { parse: [] }
      });
      return true;
    } catch (error) {
      console.error(`Could not send a mention-to-DM message to user ${userId} for guild ${guildId}:`, error);
      return false;
    }
  }

  async function deleteOriginalMessage(message) {
    try {
      await message.delete();
      return true;
    } catch (error) {
      console.error(`Could not delete a mention-to-DM message in guild ${message.guildId}:`, error);
      return false;
    }
  }

  async function handleMessageCreate(message) {
    if (
      !isFeatureEnabled(config, 'mentiontodm') ||
      !message.guildId ||
      !message.guild ||
      !message.author ||
      message.author.bot ||
      message.webhookId ||
      typeof message.content !== 'string' ||
      !client.user
    ) {
      return false;
    }

    if (!message.mentions?.users?.has(client.user.id)) return false;

    const withoutBotMention = message.content.replace(
      new RegExp(`<@!?${client.user.id}>`, 'g'),
      ''
    ).trim();
    const ownerRequest = withoutBotMention.match(OWNER_REQUEST_PREFIX);
    const requestText = ownerRequest
      ? withoutBotMention.slice(ownerRequest[0].length).trim()
      : withoutBotMention;
    if (!requestText) return false;

    const isOwnerRequest = Boolean(ownerRequest);
    const recipients = isOwnerRequest
      ? [message.guild.ownerId]
      : config.reportRecipientIds;
    if (!recipients.length) return false;

    const cooldownMs = isOwnerRequest
      ? config.ownerSupportCooldownDays * 24 * 60 * 60 * 1000
      : config.reportCooldownSeconds * 1000;
    const scope = isOwnerRequest ? 'owner-support' : `report:${message.guildId}`;
    const claimedAt = Date.now();
    const cooldown = store.claimMentionCooldown({
      scope,
      userId: message.author.id,
      cooldownMs,
      now: claimedAt
    });

    if (!cooldown.allowed) {
      const notified = await sendDirectMessage(
        message.author.id,
        `Your ${isOwnerRequest ? 'owner-support request' : 'report'} was not forwarded. ` +
          `You can send another one in about ${formatDuration(cooldown.retryAfterMs)}.`,
        message.guildId
      );
      if (!notified) return false;
      return deleteOriginalMessage(message);
    }

    const notice = createReportNotice(message, requestText, isOwnerRequest);
    let delivered = false;
    for (const recipientId of recipients) {
      if (await sendDirectMessage(recipientId, notice, message.guildId)) {
        delivered = true;
        break;
      }
    }

    if (!delivered) {
      store.releaseMentionCooldown({
        scope,
        userId: message.author.id,
        claimedAt
      });
      return false;
    }

    return deleteOriginalMessage(message);
  }

  return { handleMessageCreate };
}
