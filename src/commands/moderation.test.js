import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Collection, MessageFlags, PermissionFlagsBits } from 'discord.js';
import { createModerationCommands, moderationCommandData } from './moderation.js';

describe('moderation commands', () => {
  it('registers the moderation and reversal commands', () => {
    assert.deepEqual(
      moderationCommandData.map(command => command.toJSON().name),
      ['ban', 'kick', 'timeout', 'mute', 'unmute', 'purge', 'unban']
    );
  });

  it('places required slash-command options before optional options', () => {
    for (const command of moderationCommandData) {
      let optionalOptionSeen = false;
      for (const option of command.toJSON().options ?? []) {
        if (!option.required) optionalOptionSeen = true;
        assert.equal(
          option.required && optionalOptionSeen,
          false,
          `${command.name}.${option.name} is required after an optional option`
        );
      }
    }
  });

  it('requires an administrator before allowing a network ban', async () => {
    let response;
    const ban = createModerationCommands({})[0];
    const interaction = {
      inGuild: () => true,
      memberPermissions: {
        has: permission => permission === PermissionFlagsBits.BanMembers
      },
      options: { getString: name => name === 'scope' ? 'network' : null },
      reply: async value => {
        response = value;
      },
      deferReply: async () => {
        throw new Error('Network ban should be rejected before deferring');
      }
    };

    await ban.execute(interaction);

    assert.equal(response.flags, MessageFlags.Ephemeral);
    assert.match(response.content, /Only server administrators/);
  });

  it('persists a timed server ban and asks Discord to retain message history', async () => {
    let savedBan;
    let auditEntry;
    let deferred = false;
    let finalResponse;
    let discordBanOptions;
    const guild = {
      id: 'guild-a',
      ownerId: 'owner-a',
      members: {
        ban: async (_userId, options) => {
          discordBanOptions = options;
        }
      }
    };
    const ban = createModerationCommands({
      recordBan: value => {
        savedBan = value;
      },
      recordModerationAction: value => {
        auditEntry = value;
      }
    }, { botName: 'Community Helper' })[0];
    const interaction = {
      guild,
      guildId: guild.id,
      user: { id: 'moderator-a' },
      client: {
        user: { id: 'bot-a' },
        guilds: { cache: new Map([[guild.id, guild]]) }
      },
      memberPermissions: { has: () => true },
      options: {
        getString: name => ({ scope: 'server', reason: 'spam' })[name] ?? null,
        getUser: () => ({ id: 'user-a', username: 'test-user' }),
        getInteger: name => name === 'duration_seconds' ? 300 : null
      },
      inGuild: () => true,
      deferReply: async () => {
        deferred = true;
        interaction.deferred = true;
      },
      editReply: async value => {
        finalResponse = value;
      }
    };

    await ban.execute(interaction);

    assert.equal(deferred, true);
    assert.deepEqual(discordBanOptions, {
      deleteMessageSeconds: 0,
      reason: 'Moderator moderator-a: spam'
    });
    assert.equal(savedBan.scope, 'server');
    assert.equal(savedBan.guildId, guild.id);
    assert.deepEqual(savedBan.bannedGuildIds, [guild.id]);
    assert.equal(savedBan.expiresAt !== null, true);
    assert.equal(auditEntry.action, 'ban');
    assert.match(finalResponse.content, /1\/1 server\(s\) for 300 second\(s\)/);
    assert.match(finalResponse.content, /^Community Helper has successfully banned test-user/);
    assert.deepEqual(finalResponse.allowedMentions, { parse: [] });
  });

  it('saves a timed mute and provides a matching unmute action', async () => {
    let savedMute;
    let auditEntry;
    let muteResponse;
    let unmuteResponse;
    const higherRole = { comparePositionTo: () => 1 };
    const member = {
      id: 'user-a',
      username: 'test-user',
      roles: { highest: {} }
    };
    const guild = {
      id: 'guild-a',
      ownerId: 'owner-a',
      members: {
        fetch: async () => member,
        cache: new Map([['moderator-a', { roles: { highest: higherRole } }]]),
        me: { roles: { highest: higherRole } }
      }
    };
    const commands = createModerationCommands({
      setMute: value => {
        savedMute = value;
      },
      removeMute: () => true,
      recordModerationAction: value => {
        auditEntry = value;
      }
    });
    const makeInteraction = responseHandler => ({
      guild,
      guildId: guild.id,
      user: { id: 'moderator-a' },
      client: { user: { id: 'bot-a' } },
      memberPermissions: { has: () => true },
      options: {
        getUser: () => ({ id: 'user-a', username: 'test-user' }),
        getInteger: name => name === 'duration_seconds' ? 60 : null,
        getString: name => name === 'reason' ? 'flooding' : null
      },
      inGuild: () => true,
      reply: responseHandler
    });

    await commands[3].execute(makeInteraction(async value => {
      muteResponse = value;
    }));
    await commands[4].execute(makeInteraction(async value => {
      unmuteResponse = value;
    }));

    assert.equal(savedMute.guildId, guild.id);
    assert.equal(savedMute.userId, member.id);
    assert.equal(savedMute.expiresAt !== null, true);
    assert.equal(auditEntry.action, 'unmute');
    assert.equal(muteResponse.flags, MessageFlags.Ephemeral);
    assert.equal(unmuteResponse.flags, MessageFlags.Ephemeral);
  });

  it('purges only Discord messages and reports the server-side result', async () => {
    const now = Date.now();
    const recentMessages = new Collection([
      ['message-1', { id: 'message-1', createdTimestamp: now - 1000 }],
      ['message-2', { id: 'message-2', createdTimestamp: now - 2000 }]
    ]);
    let deletedCollection;
    let auditEntry;
    let response;
    const channel = {
      messages: {
        fetch: async ({ limit }) => {
          assert.equal(limit, 2);
          return recentMessages;
        }
      },
      bulkDelete: async messages => {
        deletedCollection = messages;
        return messages;
      }
    };
    const purge = createModerationCommands({
      recordModerationAction: value => {
        auditEntry = value;
      }
    }).find(command => command.data.name === 'purge');
    const interaction = {
      guildId: 'guild-a',
      user: { id: 'moderator-a' },
      channel,
      memberPermissions: { has: () => true },
      options: {
        getInteger: () => 2,
        getString: () => null
      },
      inGuild: () => true,
      deferReply: async () => {
        interaction.deferred = true;
      },
      editReply: async value => {
        response = value;
      }
    };

    await purge.execute(interaction);

    assert.equal(deletedCollection.size, 2);
    assert.equal(auditEntry.action, 'purge');
    assert.equal(auditEntry.affectedCount, 2);
    assert.match(response.content, /Stored message logs were not removed/);
  });

  it('records incomplete network unbans for retry without reactivating them', async () => {
    let revokingBan;
    let markRevoking;
    let auditEntry;
    let response;
    const guild = {
      id: 'guild-a',
      bans: { remove: async () => {} }
    };
    const unban = createModerationCommands({
      getBan: () => ({ banned_guild_ids: ['guild-a', 'guild-b'], reason: 'spam' }),
      recordBan: value => {
        revokingBan = value;
      },
      markBanRevoking: (scopeKey, userId) => {
        markRevoking = [scopeKey, userId];
        return true;
      },
      removeBan: () => {},
      recordModerationAction: value => {
        auditEntry = value;
      }
    }).find(command => command.data.name === 'unban');
    const interaction = {
      guildId: guild.id,
      guild,
      user: { id: 'admin-a' },
      client: { guilds: { cache: new Map([[guild.id, guild]]) } },
      memberPermissions: { has: () => true },
      options: {
        getUser: () => ({ id: 'user-a', username: 'test-user' }),
        getString: name => name === 'scope' ? 'network' : null
      },
      inGuild: () => true,
      deferReply: async () => {
        interaction.deferred = true;
      },
      editReply: async value => {
        response = value;
      }
    };

    await unban.execute(interaction);

    assert.deepEqual(revokingBan.bannedGuildIds, ['guild-a', 'guild-b']);
    assert.deepEqual(markRevoking, ['network', 'user-a']);
    assert.equal(auditEntry.result, 'partial');
    assert.match(response.content, /1 server\(s\) could not be unbanned/);
  });
});
