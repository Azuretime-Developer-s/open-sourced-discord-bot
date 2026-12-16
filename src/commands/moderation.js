import {
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
  escapeMarkdown
} from 'discord.js';

const MAX_TIMEOUT_SECONDS = 28 * 24 * 60 * 60;
const MAX_DURATION_SECONDS = 2_147_483_647;
const MAX_PURGE_AMOUNT = 100;
const BULK_DELETE_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

const reasonOption = option =>
  option
    .setName('reason')
    .setDescription('Reason recorded in the moderation audit log')
    .setMaxLength(400)
    .setRequired(false);

const userOption = option =>
  option
    .setName('user')
    .setDescription('User to moderate')
    .setRequired(true);

export const moderationCommandData = [
  new SlashCommandBuilder()
    .setName('ban')
    .setDescription('Ban a user from this server or the bot network')
    .addUserOption(userOption)
    .addStringOption(option =>
      option
        .setName('scope')
        .setDescription('Choose which servers to ban the user from')
        .addChoices(
          { name: 'This server only', value: 'server' },
          { name: 'Every server using this bot', value: 'network' }
        )
        .setRequired(true)
    )
    .addIntegerOption(option =>
      option
        .setName('duration_seconds')
        .setDescription('Omit for a permanent ban')
        .setMinValue(1)
        .setMaxValue(MAX_DURATION_SECONDS)
        .setRequired(false)
    )
    .addStringOption(reasonOption)
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers),

  new SlashCommandBuilder()
    .setName('kick')
    .setDescription('Kick a member from this server')
    .addUserOption(userOption)
    .addStringOption(reasonOption)
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers),

  new SlashCommandBuilder()
    .setName('timeout')
    .setDescription('Timeout a member for a number of seconds')
    .addUserOption(userOption)
    .addIntegerOption(option =>
      option
        .setName('duration_seconds')
        .setDescription('Timeout duration, up to 28 days')
        .setMinValue(1)
        .setMaxValue(MAX_TIMEOUT_SECONDS)
        .setRequired(true)
    )
    .addStringOption(reasonOption)
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),

  new SlashCommandBuilder()
    .setName('mute')
    .setDescription("Delete a member's messages until their mute expires")
    .addUserOption(userOption)
    .addIntegerOption(option =>
      option
        .setName('duration_seconds')
        .setDescription('Omit for a permanent mute')
        .setMinValue(1)
        .setMaxValue(MAX_DURATION_SECONDS)
        .setRequired(false)
    )
    .addStringOption(reasonOption)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),

  new SlashCommandBuilder()
    .setName('unmute')
    .setDescription("Remove a member's message mute")
    .addUserOption(userOption)
    .addStringOption(reasonOption)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),

  new SlashCommandBuilder()
    .setName('purge')
    .setDescription('Delete recent messages from this channel')
    .addIntegerOption(option =>
      option
        .setName('amount')
        .setDescription('Number of recent messages to remove (1-100)')
        .setMinValue(1)
        .setMaxValue(MAX_PURGE_AMOUNT)
        .setRequired(true)
    )
    .addStringOption(reasonOption)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),

  new SlashCommandBuilder()
    .setName('unban')
    .setDescription('Unban a user from this server or the bot network')
    .addUserOption(userOption)
    .addStringOption(option =>
      option
        .setName('scope')
        .setDescription('Choose which servers to unban the user from')
        .addChoices(
          { name: 'This server only', value: 'server' },
          { name: 'Every server using this bot', value: 'network' }
        )
        .setRequired(true)
    )
    .addStringOption(reasonOption)
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
];

async function requirePermission(interaction, permission, permissionName) {
  if (
    interaction.inGuild() &&
    interaction.memberPermissions?.has(permission)
  ) {
    return true;
  }

  await interaction.reply({
    content: `You need the ${permissionName} permission to use this command.`,
    flags: MessageFlags.Ephemeral
  });
  return false;
}

async function fetchMember(interaction, user) {
  try {
    return await interaction.guild.members.fetch(user.id);
  } catch (error) {
    if (error.code === 10007) return null;
    throw error;
  }
}

function targetBlockReason(interaction, member) {
  const guild = interaction.guild;
  if (member.id === guild.ownerId) return 'The server owner cannot be moderated by a bot.';
  if (member.id === interaction.user.id) return 'You cannot moderate yourself.';
  if (member.id === interaction.client.user.id) return 'The bot cannot moderate itself.';

  const actor = guild.members.cache.get(interaction.user.id);
  if (
    interaction.user.id !== guild.ownerId &&
    actor &&
    actor.roles.highest.comparePositionTo(member.roles.highest) <= 0
  ) {
    return 'You can only moderate members below your highest role.';
  }

  const botMember = guild.members.me;
  if (botMember && botMember.roles.highest.comparePositionTo(member.roles.highest) <= 0) {
    return 'The bot can only moderate members below its highest role.';
  }

  return null;
}

function getReason(interaction) {
  return interaction.options.getString('reason')?.trim() || null;
}

function toDiscordAuditReason(reason, actorId) {
  return `Moderator ${actorId}: ${reason || 'No reason provided'}`;
}

function isUnknownBan(error) {
  return error.code === 10026 || error.rawError?.code === 10026 || error.status === 404;
}

function recordAction(store, interaction, details) {
  try {
    store.recordModerationAction({
      guildId: interaction.guildId,
      actorId: interaction.user.id,
      ...details
    });
    return true;
  } catch (error) {
    console.error(`Could not save the ${details.action} audit entry:`, error);
    return false;
  }
}

function auditWarning(saved) {
  return saved ? '' : ' Warning: the audit entry could not be saved.';
}

function replyText(interaction, content) {
  if (interaction.deferred || interaction.replied) {
    return interaction.editReply({
      content,
      embeds: [],
      components: [],
      allowedMentions: { parse: [] }
    });
  }
  return interaction.reply({
    content,
    flags: MessageFlags.Ephemeral,
    allowedMentions: { parse: [] }
  });
}

function successPrefix(botName, action) {
  return `${escapeMarkdown(botName)} has successfully ${action}`;
}

function createBanCommand(store, botName) {
  return {
    data: moderationCommandData[0],
    async execute(interaction) {
      if (!(await requirePermission(interaction, PermissionFlagsBits.BanMembers, 'Ban Members'))) {
        return;
      }

      const scope = interaction.options.getString('scope', true);
      if (
        scope === 'network' &&
        !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)
      ) {
        await replyText(interaction, 'Only server administrators can issue a network ban.');
        return;
      }

      const user = interaction.options.getUser('user', true);
      if (user.id === interaction.user.id) {
        await replyText(interaction, 'You cannot ban yourself.');
        return;
      }
      if (user.id === interaction.client.user.id) {
        await replyText(interaction, 'The bot cannot ban itself.');
        return;
      }
      if (user.id === interaction.guild.ownerId) {
        await replyText(interaction, 'The server owner cannot be banned by a bot.');
        return;
      }

      const reason = getReason(interaction);
      const durationSeconds = interaction.options.getInteger('duration_seconds');
      const expiresAt = durationSeconds
        ? new Date(Date.now() + durationSeconds * 1000).toISOString()
        : null;
      const guilds = scope === 'network'
        ? [...interaction.client.guilds.cache.values()]
        : [interaction.guild];
      const outcomes = [];

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      for (const guild of guilds) {
        try {
          await guild.members.ban(user.id, {
            deleteMessageSeconds: 0,
            reason: toDiscordAuditReason(reason, interaction.user.id)
          });
          outcomes.push({ guildId: guild.id, success: true });
        } catch (error) {
          console.error(`Ban failed in guild ${guild.id}:`, error);
          outcomes.push({
            guildId: guild.id,
            success: false,
            errorCode: error.code ?? error.status ?? 'unknown'
          });
        }
      }

      const successfulGuildIds = outcomes
        .filter(outcome => outcome.success)
        .map(outcome => outcome.guildId);
      const failedCount = outcomes.length - successfulGuildIds.length;
      const result = successfulGuildIds.length === 0
        ? 'failed'
        : failedCount > 0
          ? 'partial'
          : 'success';

      let scheduleSaved = true;
      if (successfulGuildIds.length > 0) {
        try {
          store.recordBan({
            scope,
            guildId: interaction.guildId,
            userId: user.id,
            actorId: interaction.user.id,
            reason,
            expiresAt,
            bannedGuildIds: successfulGuildIds
          });
        } catch (error) {
          scheduleSaved = false;
          console.error('Ban succeeded, but its schedule could not be saved:', error);
        }
      }

      const auditSaved = recordAction(store, interaction, {
        targetId: user.id,
        action: 'ban',
        scope,
        reason,
        durationSeconds,
        affectedCount: successfulGuildIds.length,
        result,
        details: { outcomes }
      });

      const duration = durationSeconds
        ? ` for ${durationSeconds} second(s)`
        : ' permanently';
      const scopeText = scope === 'network' ? ' across the bot network' : '';
      const persistenceWarning = scheduleSaved
        ? ''
        : durationSeconds
          ? ' Warning: automatic expiry was not saved; unban this user manually.'
          : ' Warning: this ban was not saved for network propagation or audit.';
      const targetName = escapeMarkdown(user.username);
      const resultText = result === 'failed'
        ? `${escapeMarkdown(botName)} could not ban ${targetName}`
        : result === 'partial'
          ? `${escapeMarkdown(botName)} partially banned ${targetName}`
          : successPrefix(botName, `banned ${targetName}`);
      await replyText(
        interaction,
        `${resultText}${scopeText}: ` +
          `${successfulGuildIds.length}/${outcomes.length} server(s)${duration}.` +
          (failedCount ? ` ${failedCount} server(s) could not be banned.` : '') +
          persistenceWarning +
          auditWarning(auditSaved)
      );
    }
  };
}

function createKickCommand(store, botName) {
  return {
    data: moderationCommandData[1],
    async execute(interaction) {
      if (!(await requirePermission(interaction, PermissionFlagsBits.KickMembers, 'Kick Members'))) {
        return;
      }

      const user = interaction.options.getUser('user', true);
      const member = await fetchMember(interaction, user);
      if (!member) {
        await replyText(interaction, 'That user is not a member of this server.');
        return;
      }

      const blocked = targetBlockReason(interaction, member);
      if (blocked) {
        await replyText(interaction, blocked);
        return;
      }

      const reason = getReason(interaction);
      await member.kick(toDiscordAuditReason(reason, interaction.user.id));
      const auditSaved = recordAction(store, interaction, {
        targetId: user.id,
        action: 'kick',
        reason,
        affectedCount: 1
      });
      await replyText(
        interaction,
        `${successPrefix(botName, `kicked ${escapeMarkdown(user.username)}`)}.${auditWarning(auditSaved)}`
      );
    }
  };
}

function createTimeoutCommand(store, botName) {
  return {
    data: moderationCommandData[2],
    async execute(interaction) {
      if (!(await requirePermission(interaction, PermissionFlagsBits.ModerateMembers, 'Moderate Members'))) {
        return;
      }

      const user = interaction.options.getUser('user', true);
      const durationSeconds = interaction.options.getInteger('duration_seconds', true);
      const member = await fetchMember(interaction, user);
      if (!member) {
        await replyText(interaction, 'That user is not a member of this server.');
        return;
      }

      const blocked = targetBlockReason(interaction, member);
      if (blocked) {
        await replyText(interaction, blocked);
        return;
      }

      const reason = getReason(interaction);
      await member.timeout(
        durationSeconds * 1000,
        toDiscordAuditReason(reason, interaction.user.id)
      );
      const auditSaved = recordAction(store, interaction, {
        targetId: user.id,
        action: 'timeout',
        reason,
        durationSeconds,
        affectedCount: 1
      });
      await replyText(
        interaction,
        `${successPrefix(botName, `timed out ${escapeMarkdown(user.username)} for ${durationSeconds} second(s)`)}.` +
          auditWarning(auditSaved)
      );
    }
  };
}

function createMuteCommand(store, botName) {
  return {
    data: moderationCommandData[3],
    async execute(interaction) {
      if (!(await requirePermission(interaction, PermissionFlagsBits.ManageMessages, 'Manage Messages'))) {
        return;
      }

      const user = interaction.options.getUser('user', true);
      const member = await fetchMember(interaction, user);
      if (!member) {
        await replyText(interaction, 'That user is not a member of this server.');
        return;
      }

      const blocked = targetBlockReason(interaction, member);
      if (blocked) {
        await replyText(interaction, blocked);
        return;
      }

      const reason = getReason(interaction);
      const durationSeconds = interaction.options.getInteger('duration_seconds');
      const expiresAt = durationSeconds
        ? new Date(Date.now() + durationSeconds * 1000).toISOString()
        : null;

      store.setMute({
        guildId: interaction.guildId,
        userId: user.id,
        actorId: interaction.user.id,
        reason,
        expiresAt
      });
      const auditSaved = recordAction(store, interaction, {
        targetId: user.id,
        action: 'mute',
        reason,
        durationSeconds,
        affectedCount: 1
      });
      await replyText(
        interaction,
        `${successPrefix(
          botName,
          `muted ${escapeMarkdown(user.username)}${durationSeconds ? ` for ${durationSeconds} second(s)` : ' until unmuted'}`
        )}.` +
          auditWarning(auditSaved)
      );
    }
  };
}

function createUnmuteCommand(store, botName) {
  return {
    data: moderationCommandData[4],
    async execute(interaction) {
      if (!(await requirePermission(interaction, PermissionFlagsBits.ManageMessages, 'Manage Messages'))) {
        return;
      }

      const user = interaction.options.getUser('user', true);
      const reason = getReason(interaction);
      const removed = store.removeMute(interaction.guildId, user.id);
      const auditSaved = recordAction(store, interaction, {
        targetId: user.id,
        action: 'unmute',
        reason,
        affectedCount: removed ? 1 : 0,
        result: removed ? 'success' : 'not_muted'
      });
      await replyText(
        interaction,
        (removed
          ? `${successPrefix(botName, `unmuted ${escapeMarkdown(user.username)}`)}.`
          : `${escapeMarkdown(user.username)} is not muted.`) +
          auditWarning(auditSaved)
      );
    }
  };
}

function createPurgeCommand(store, botName) {
  return {
    data: moderationCommandData[5],
    async execute(interaction) {
      if (!(await requirePermission(interaction, PermissionFlagsBits.ManageMessages, 'Manage Messages'))) {
        return;
      }

      const channel = interaction.channel;
      if (
        !channel ||
        typeof channel.messages?.fetch !== 'function' ||
        typeof channel.bulkDelete !== 'function'
      ) {
        await replyText(interaction, 'Use /purge in a server text channel.');
        return;
      }

      const amount = interaction.options.getInteger('amount', true);
      const reason = getReason(interaction);
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const messages = await channel.messages.fetch({ limit: amount });
      const cutoff = Date.now() - BULK_DELETE_MAX_AGE_MS;
      const eligible = messages.filter(message => message.createdTimestamp > cutoff);
      const skippedOld = messages.size - eligible.size;
      let deletedCount = 0;

      if (eligible.size === 1) {
        await eligible.first().delete();
        deletedCount = 1;
      } else if (eligible.size > 1) {
        deletedCount = (await channel.bulkDelete(eligible, true)).size;
      }

      const auditSaved = recordAction(store, interaction, {
        action: 'purge',
        reason,
        affectedCount: deletedCount,
        result: 'success',
        details: { requestedCount: amount, skippedOlderThan14Days: skippedOld }
      });

      const oldMessageNote = skippedOld
        ? ` ${skippedOld} message(s) older than 14 days were skipped.`
        : '';
      await replyText(
        interaction,
        `${successPrefix(botName, `purged ${deletedCount} message(s) from this channel`)}.` +
          `${oldMessageNote} ` +
          'Stored message logs were not removed.' +
          auditWarning(auditSaved)
      );
    }
  };
}

function createUnbanCommand(store, botName) {
  return {
    data: moderationCommandData[6],
    async execute(interaction) {
      if (!(await requirePermission(interaction, PermissionFlagsBits.BanMembers, 'Ban Members'))) {
        return;
      }

      const scope = interaction.options.getString('scope', true);
      if (
        scope === 'network' &&
        !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)
      ) {
        await replyText(interaction, 'Only server administrators can issue a network unban.');
        return;
      }

      const user = interaction.options.getUser('user', true);
      const reason = getReason(interaction);
      const scopeKey = scope === 'network' ? 'network' : `guild:${interaction.guildId}`;
      const recordedBan = store.getBan(scopeKey, user.id);
      const guildIds = scope === 'network'
        ? new Set([
            ...(recordedBan?.banned_guild_ids ?? []),
            ...interaction.client.guilds.cache.keys()
          ])
        : new Set([interaction.guildId]);
      const outcomes = [];

      store.recordBan({
        scope,
        guildId: interaction.guildId,
        userId: user.id,
        actorId: interaction.user.id,
        reason: recordedBan?.reason ?? reason,
        expiresAt: new Date().toISOString(),
        bannedGuildIds: [...guildIds]
      });
      if (!store.markBanRevoking(scopeKey, user.id)) {
        throw new Error(`Could not schedule the ${scope} unban retry`);
      }

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      for (const guildId of guildIds) {
        const guild = interaction.client.guilds.cache.get(guildId);
        if (!guild) {
          outcomes.push({ guildId, success: false, errorCode: 'not_in_cache' });
          continue;
        }

        try {
          await guild.bans.remove(
            user.id,
            toDiscordAuditReason(reason, interaction.user.id)
          );
          outcomes.push({ guildId, success: true });
        } catch (error) {
          if (isUnknownBan(error)) {
            outcomes.push({ guildId, success: true, alreadyUnbanned: true });
            continue;
          }
          console.error(`Unban failed in guild ${guildId}:`, error);
          outcomes.push({
            guildId,
            success: false,
            errorCode: error.code ?? error.status ?? 'unknown'
          });
        }
      }

      const successfulCount = outcomes.filter(outcome => outcome.success).length;
      const failedCount = outcomes.length - successfulCount;
      let scheduleCleanupFailed = false;
      if (!failedCount) {
        try {
          store.removeBan(scopeKey, user.id);
        } catch (error) {
          scheduleCleanupFailed = true;
          console.error('Unban succeeded, but its retry schedule could not be cleared:', error);
        }
      }

      const auditSaved = recordAction(store, interaction, {
        targetId: user.id,
        action: 'unban',
        scope,
        reason,
        affectedCount: successfulCount,
        result: failedCount ? successfulCount ? 'partial' : 'failed' : 'success',
        details: { outcomes }
      });

      const scopeText = scope === 'network' ? ' across the bot network' : '';
      const resultText = failedCount
        ? successfulCount
          ? `${escapeMarkdown(botName)} partially unbanned ${escapeMarkdown(user.username)}`
          : `${escapeMarkdown(botName)} could not unban ${escapeMarkdown(user.username)}`
        : successPrefix(botName, `unbanned ${escapeMarkdown(user.username)}`);
      await replyText(
        interaction,
        `${resultText}${scopeText}: ` +
          `${successfulCount}/${outcomes.length} server(s).` +
          (failedCount ? ` ${failedCount} server(s) could not be unbanned; retry is scheduled.` : '') +
          (scheduleCleanupFailed ? ' Warning: the unban schedule still needs cleanup.' : '') +
          auditWarning(auditSaved)
      );
    }
  };
}

export function createModerationCommands(store, config = { botName: 'Open Sourced Discord Bot' }) {
  const { botName } = config;
  return [
    createBanCommand(store, botName),
    createKickCommand(store, botName),
    createTimeoutCommand(store, botName),
    createMuteCommand(store, botName),
    createUnmuteCommand(store, botName),
    createPurgeCommand(store, botName),
    createUnbanCommand(store, botName)
  ];
}
