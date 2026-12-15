const NOTICE_INTERVAL_MS = 15_000;
const RETRY_INTERVAL_MS = 5 * 60_000;
const RECONCILE_INTERVAL_MS = 30_000;

function isUnknownBan(error) {
  return error.code === 10026 ||
    error.rawError?.code === 10026 ||
    error.status === 404;
}

export function createModerationLifecycle(client, store) {
  const muteNoticeTimes = new Map();
  const networkBanRetryTimes = new Map();
  const loggedNetworkBanFailures = new Set();
  let reconcileTimer;
  let reconciliationRunning = false;

  async function handleMessageCreate(message) {
    if (!message.guildId || !message.author || message.author.bot || message.webhookId) return;

    const mute = store.getMute(message.guildId, message.author.id);
    if (!mute || (mute.expires_at && Date.parse(mute.expires_at) <= Date.now())) return;

    try {
      await message.delete();
    } catch (error) {
      console.error(`Could not delete a muted user's message in guild ${message.guildId}:`, error);
      return;
    }

    const key = `${message.guildId}:${message.author.id}`;
    const now = Date.now();
    const previousNotice = muteNoticeTimes.get(key) ?? 0;
    if (now - previousNotice < NOTICE_INTERVAL_MS) return;
    muteNoticeTimes.set(key, now);

    if (muteNoticeTimes.size > 2000) {
      for (const [noticeKey, sentAt] of muteNoticeTimes) {
        if (now - sentAt >= NOTICE_INTERVAL_MS) muteNoticeTimes.delete(noticeKey);
      }
    }

    try {
      await message.channel.send({
        content: "You're muted.",
        allowedMentions: { parse: [] }
      });
    } catch (error) {
      muteNoticeTimes.delete(key);
      console.error(`Could not send a mute notice in guild ${message.guildId}:`, error);
    }
  }

  async function expireMutes() {
    const dueMutes = store.getExpiredMutes();
    for (const mute of dueMutes) {
      let removed;
      try {
        removed = store.removeMute(mute.guild_id, mute.user_id);
      } catch (error) {
        console.error(`Could not expire mute for user ${mute.user_id}:`, error);
        continue;
      }
      if (!removed) continue;

      try {
        store.recordModerationAction({
          guildId: mute.guild_id,
          actorId: client.user.id,
          targetId: mute.user_id,
          action: 'mute_expired',
          scope: 'server',
          reason: 'Mute duration expired',
          affectedCount: 1,
          details: { automatic: true, setBy: mute.actor_id }
        });
      } catch (error) {
        console.error(`Mute expired, but its audit entry could not be saved for ${mute.user_id}:`, error);
      }
    }
  }

  async function expireBans() {
    const dueBans = store.getExpiredBans();
    for (const ban of dueBans) {
      let allResolved = true;

      for (const guildId of ban.banned_guild_ids) {
        const guild = client.guilds.cache.get(guildId);
        if (!guild) {
          allResolved = false;
          continue;
        }

        if (
          store.hasOtherActiveBan(
            ban.user_id,
            ban.scope_key,
            guildId
          )
        ) {
          networkBanRetryTimes.delete(`expiry:${ban.scope_key}:${ban.user_id}:${guildId}`);
          continue;
        }

        const retryKey = `expiry:${ban.scope_key}:${ban.user_id}:${guildId}`;
        const lastAttempt = networkBanRetryTimes.get(retryKey) ?? 0;
        if (Date.now() - lastAttempt < RETRY_INTERVAL_MS) {
          allResolved = false;
          continue;
        }
        networkBanRetryTimes.set(retryKey, Date.now());

        try {
          await guild.bans.remove(ban.user_id, 'Timed ban expired');
          networkBanRetryTimes.delete(retryKey);
        } catch (error) {
          if (isUnknownBan(error)) {
            networkBanRetryTimes.delete(retryKey);
          } else {
            allResolved = false;
            console.error(`Could not expire a ban in guild ${guildId}:`, error);
          }
        }
      }

      if (!allResolved) continue;

      try {
        store.removeBan(ban.scope_key, ban.user_id);
      } catch (error) {
        console.error(`Could not remove the expired ban schedule for ${ban.user_id}:`, error);
        continue;
      }

      try {
        store.recordModerationAction({
          guildId: ban.origin_guild_id,
          actorId: client.user.id,
          targetId: ban.user_id,
          action: ban.status === 'revoking' ? 'unban_completed' : 'ban_expired',
          scope: ban.scope_key === 'network' ? 'network' : 'server',
          reason: ban.status === 'revoking' ? 'Network ban removed' : 'Timed ban expired',
          affectedCount: ban.banned_guild_ids.length,
          details: {
            automatic: true,
            setBy: ban.actor_id,
            revocationRequested: ban.status === 'revoking'
          }
        });
      } catch (error) {
        console.error(`Ban expired, but its audit entry could not be saved for ${ban.user_id}:`, error);
      }
    }
  }

  async function applyNetworkBansToGuild(guild) {
    const bans = store.getActiveNetworkBans();

    for (const ban of bans) {
      if (ban.banned_guild_ids.includes(guild.id)) continue;

      const retryKey = `${guild.id}:${ban.user_id}`;
      const lastAttempt = networkBanRetryTimes.get(retryKey) ?? 0;
      if (Date.now() - lastAttempt < RETRY_INTERVAL_MS) continue;
      networkBanRetryTimes.set(retryKey, Date.now());

      try {
        await guild.members.ban(ban.user_id, {
          deleteMessageSeconds: 0,
          reason: `Active network ban from server ${ban.origin_guild_id}`
        });
      } catch (error) {
        console.error(`Could not apply an active network ban in guild ${guild.id}:`, error);
        if (!loggedNetworkBanFailures.has(retryKey)) {
          loggedNetworkBanFailures.add(retryKey);
          try {
            store.recordModerationAction({
              guildId: guild.id,
              actorId: client.user.id,
              targetId: ban.user_id,
              action: 'network_ban_apply_failed',
              scope: 'network',
              reason: ban.reason,
              affectedCount: 0,
              result: 'failed',
              details: {
                automatic: true,
                originatedIn: ban.origin_guild_id,
                errorCode: error.code ?? error.status ?? 'unknown'
              }
            });
          } catch (auditError) {
            console.error('Could not write a network-ban failure audit entry:', auditError);
          }
        }
        continue;
      }

      let newlyAdded;
      try {
        newlyAdded = store.addBannedGuild('network', ban.user_id, guild.id);
      } catch (error) {
        console.error(`Network ban applied in guild ${guild.id}, but its state could not be saved:`, error);
        continue;
      }

      loggedNetworkBanFailures.delete(retryKey);
      networkBanRetryTimes.delete(retryKey);
      if (newlyAdded) {
        try {
          store.recordModerationAction({
            guildId: guild.id,
            actorId: client.user.id,
            targetId: ban.user_id,
            action: 'network_ban_applied',
            scope: 'network',
            reason: ban.reason,
            affectedCount: 1,
            details: { automatic: true, originatedIn: ban.origin_guild_id, setBy: ban.actor_id }
          });
        } catch (error) {
          console.error(`Network ban applied in guild ${guild.id}, but its audit entry could not be saved:`, error);
        }
      }
    }
  }

  async function reconcile() {
    if (reconciliationRunning) return;
    reconciliationRunning = true;

    try {
      await expireMutes();
      await expireBans();
      for (const guild of client.guilds.cache.values()) {
        await applyNetworkBansToGuild(guild);
      }
    } finally {
      reconciliationRunning = false;
    }
  }

  function start() {
    if (reconcileTimer) return;

    void reconcile().catch(error => console.error('Moderation reconciliation failed:', error));
    reconcileTimer = setInterval(() => {
      void reconcile().catch(error => console.error('Moderation reconciliation failed:', error));
    }, RECONCILE_INTERVAL_MS);
    reconcileTimer.unref?.();
  }

  return { handleMessageCreate, applyNetworkBansToGuild, reconcile, start };
}
