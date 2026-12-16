import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = fileURLToPath(new URL('../', import.meta.url));
const databasePath = path.join(projectRoot, 'data', 'message-logs.sqlite');

export function createMessageLogStore(database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS message_logs (
      message_id TEXT PRIMARY KEY,
      guild_id TEXT NOT NULL,
      channel_id TEXT NOT NULL,
      author_id TEXT NOT NULL,
      author_name TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL,
      edited_at TEXT,
      deleted_at TEXT,
      attachment_count INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS message_logs_guild_created
      ON message_logs (guild_id, created_at DESC, message_id DESC);
    CREATE TABLE IF NOT EXISTS active_mutes (
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      reason TEXT,
      created_at TEXT NOT NULL,
      expires_at TEXT,
      PRIMARY KEY (guild_id, user_id)
    );
    CREATE INDEX IF NOT EXISTS active_mutes_expiry
      ON active_mutes (expires_at);
    CREATE TABLE IF NOT EXISTS active_bans (
      scope_key TEXT NOT NULL,
      origin_guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      reason TEXT,
      created_at TEXT NOT NULL,
      expires_at TEXT,
      banned_guild_ids TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      PRIMARY KEY (scope_key, user_id)
    );
    CREATE INDEX IF NOT EXISTS active_bans_expiry
      ON active_bans (expires_at);
    CREATE TABLE IF NOT EXISTS moderation_actions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      target_id TEXT,
      action TEXT NOT NULL,
      scope TEXT NOT NULL,
      reason TEXT,
      duration_seconds INTEGER,
      affected_count INTEGER,
      result TEXT NOT NULL,
      details_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS moderation_actions_guild_created
      ON moderation_actions (guild_id, created_at DESC);
    CREATE TABLE IF NOT EXISTS mention_cooldowns (
      scope TEXT NOT NULL,
      user_id TEXT NOT NULL,
      last_requested_at INTEGER NOT NULL,
      PRIMARY KEY (scope, user_id)
    );
  `);

  const insertMessage = database.prepare(`
    INSERT INTO message_logs (
      message_id, guild_id, channel_id, author_id, author_name,
      content, created_at, attachment_count
    ) VALUES (
      @messageId, @guildId, @channelId, @authorId, @authorName,
      @content, @createdAt, @attachmentCount
    )
    ON CONFLICT(message_id) DO UPDATE SET
      content = excluded.content,
      attachment_count = excluded.attachment_count
  `);

  const updateMessage = database.prepare(`
    UPDATE message_logs
    SET content = @content,
        edited_at = @editedAt,
        attachment_count = @attachmentCount
    WHERE message_id = @messageId AND guild_id = @guildId
  `);
  const markDeleted = database.prepare(`
    UPDATE message_logs
    SET deleted_at = COALESCE(deleted_at, @deletedAt)
    WHERE message_id = @messageId AND guild_id = @guildId
  `);
  const countMessages = database.prepare(`
    SELECT COUNT(*) AS total FROM message_logs WHERE guild_id = ?
  `);
  const selectPage = database.prepare(`
    SELECT message_id, channel_id, author_id, author_name, content,
           created_at, edited_at, deleted_at, attachment_count
    FROM message_logs
    WHERE guild_id = ?
    ORDER BY created_at DESC, message_id DESC
    LIMIT ? OFFSET ?
  `);
  const upsertMute = database.prepare(`
    INSERT INTO active_mutes (guild_id, user_id, actor_id, reason, created_at, expires_at)
    VALUES (@guildId, @userId, @actorId, @reason, @createdAt, @expiresAt)
    ON CONFLICT(guild_id, user_id) DO UPDATE SET
      actor_id = excluded.actor_id,
      reason = excluded.reason,
      created_at = excluded.created_at,
      expires_at = excluded.expires_at
  `);
  const selectMute = database.prepare(`
    SELECT guild_id, user_id, actor_id, reason, created_at, expires_at
    FROM active_mutes WHERE guild_id = ? AND user_id = ?
  `);
  const selectExpiredMutes = database.prepare(`
    SELECT guild_id, user_id, actor_id, reason, created_at, expires_at
    FROM active_mutes WHERE expires_at IS NOT NULL AND expires_at <= ?
  `);
  const deleteMute = database.prepare(`
    DELETE FROM active_mutes WHERE guild_id = ? AND user_id = ?
  `);
  const upsertBan = database.prepare(`
    INSERT INTO active_bans (
      scope_key, origin_guild_id, user_id, actor_id, reason,
      created_at, expires_at, banned_guild_ids, status
    ) VALUES (
      @scopeKey, @originGuildId, @userId, @actorId, @reason,
      @createdAt, @expiresAt, @bannedGuildIds, 'active'
    )
    ON CONFLICT(scope_key, user_id) DO UPDATE SET
      origin_guild_id = excluded.origin_guild_id,
      actor_id = excluded.actor_id,
      reason = excluded.reason,
      created_at = excluded.created_at,
      expires_at = excluded.expires_at,
      banned_guild_ids = excluded.banned_guild_ids,
      status = 'active'
  `);
  const selectBan = database.prepare(`
    SELECT scope_key, origin_guild_id, user_id, actor_id, reason,
           created_at, expires_at, banned_guild_ids, status
    FROM active_bans WHERE scope_key = ? AND user_id = ?
  `);
  const selectNetworkBans = database.prepare(`
    SELECT scope_key, origin_guild_id, user_id, actor_id, reason,
           created_at, expires_at, banned_guild_ids, status
    FROM active_bans
    WHERE scope_key = 'network' AND status = 'active'
      AND (expires_at IS NULL OR expires_at > ?)
  `);
  const selectExpiredBans = database.prepare(`
    SELECT scope_key, origin_guild_id, user_id, actor_id, reason,
           created_at, expires_at, banned_guild_ids, status
    FROM active_bans WHERE expires_at IS NOT NULL AND expires_at <= ?
  `);
  const updateBannedGuildIds = database.prepare(`
    UPDATE active_bans SET banned_guild_ids = ?
    WHERE scope_key = ? AND user_id = ?
  `);
  const markBanRevoking = database.prepare(`
    UPDATE active_bans
    SET status = 'revoking', expires_at = ?
    WHERE scope_key = ? AND user_id = ?
  `);
  const deleteBan = database.prepare(`
    DELETE FROM active_bans WHERE scope_key = ? AND user_id = ?
  `);
  const selectOtherActiveBan = database.prepare(`
    SELECT scope_key FROM active_bans
    WHERE user_id = ? AND scope_key != ?
      AND status = 'active'
      AND (expires_at IS NULL OR expires_at > ?)
  `);
  const insertModerationAction = database.prepare(`
    INSERT INTO moderation_actions (
      guild_id, actor_id, target_id, action, scope, reason,
      duration_seconds, affected_count, result, details_json, created_at
    ) VALUES (
      @guildId, @actorId, @targetId, @action, @scope, @reason,
      @durationSeconds, @affectedCount, @result, @detailsJson, @createdAt
    )
  `);
  const selectMentionCooldown = database.prepare(`
    SELECT last_requested_at FROM mention_cooldowns
    WHERE scope = ? AND user_id = ?
  `);
  const upsertMentionCooldown = database.prepare(`
    INSERT INTO mention_cooldowns (scope, user_id, last_requested_at)
    VALUES (?, ?, ?)
    ON CONFLICT(scope, user_id) DO UPDATE SET
      last_requested_at = excluded.last_requested_at
  `);
  const deleteMentionCooldown = database.prepare(`
    DELETE FROM mention_cooldowns
    WHERE scope = ? AND user_id = ? AND last_requested_at = ?
  `);
  const claimMentionCooldown = database.transaction(({ scope, userId, cooldownMs, now }) => {
    const previous = selectMentionCooldown.get(scope, userId);
    const retryAfterMs = previous
      ? cooldownMs - (now - previous.last_requested_at)
      : 0;
    if (retryAfterMs > 0) return { allowed: false, retryAfterMs };

    upsertMentionCooldown.run(scope, userId, now);
    return { allowed: true, retryAfterMs: 0 };
  });

  return {
    recordMessage(message) {
      insertMessage.run({
        messageId: message.id,
        guildId: message.guildId,
        channelId: message.channelId,
        authorId: message.author.id,
        authorName: message.author.username,
        content: message.content ?? '',
        createdAt: new Date(message.createdTimestamp).toISOString(),
        attachmentCount: message.attachments.size
      });
    },

    updateMessage(message) {
      if (typeof message.content !== 'string') return;

      updateMessage.run({
        messageId: message.id,
        guildId: message.guildId,
        content: message.content,
        editedAt: new Date(message.editedTimestamp ?? Date.now()).toISOString(),
        attachmentCount: message.attachments.size
      });
    },

    markMessageDeleted(messageId, guildId, deletedAt = new Date().toISOString()) {
      markDeleted.run({ messageId, guildId, deletedAt });
    },

    markMessagesDeleted(messages, deletedAt = new Date().toISOString()) {
      const markAllDeleted = database.transaction(items => {
        for (const { id, guildId } of items) {
          if (guildId) markDeleted.run({ messageId: id, guildId, deletedAt });
        }
      });

      markAllDeleted(messages);
    },

    setMute({ guildId, userId, actorId, reason, expiresAt, createdAt = new Date().toISOString() }) {
      upsertMute.run({ guildId, userId, actorId, reason, createdAt, expiresAt });
    },

    getMute(guildId, userId) {
      return selectMute.get(guildId, userId) ?? null;
    },

    getExpiredMutes(now = new Date().toISOString()) {
      return selectExpiredMutes.all(now);
    },

    removeMute(guildId, userId) {
      return deleteMute.run(guildId, userId).changes > 0;
    },

    recordBan({ scope, guildId, userId, actorId, reason, expiresAt = null, bannedGuildIds, createdAt = new Date().toISOString() }) {
      const scopeKey = scope === 'network' ? 'network' : `guild:${guildId}`;
      const existing = selectBan.get(scopeKey, userId);
      const allGuildIds = new Set([
        ...(existing ? JSON.parse(existing.banned_guild_ids) : []),
        ...bannedGuildIds
      ]);

      upsertBan.run({
        scopeKey,
        originGuildId: guildId,
        userId,
        actorId,
        reason,
        createdAt,
        expiresAt,
        bannedGuildIds: JSON.stringify([...allGuildIds])
      });
    },

    getActiveNetworkBans(now = new Date().toISOString()) {
      return selectNetworkBans.all(now).map(ban => ({
        ...ban,
        banned_guild_ids: JSON.parse(ban.banned_guild_ids)
      }));
    },

    getBan(scopeKey, userId) {
      const ban = selectBan.get(scopeKey, userId);
      return ban
        ? { ...ban, banned_guild_ids: JSON.parse(ban.banned_guild_ids) }
        : null;
    },

    getExpiredBans(now = new Date().toISOString()) {
      return selectExpiredBans.all(now).map(ban => ({
        ...ban,
        banned_guild_ids: JSON.parse(ban.banned_guild_ids)
      }));
    },

    markBanRevoking(scopeKey, userId, now = new Date().toISOString()) {
      return markBanRevoking.run(now, scopeKey, userId).changes > 0;
    },

    addBannedGuild(scopeKey, userId, guildId) {
      const ban = selectBan.get(scopeKey, userId);
      if (!ban) return false;

      const guildIds = new Set(JSON.parse(ban.banned_guild_ids));
      if (guildIds.has(guildId)) return false;

      guildIds.add(guildId);
      updateBannedGuildIds.run(JSON.stringify([...guildIds]), scopeKey, userId);
      return true;
    },

    hasOtherActiveBan(userId, scopeKey, guildId, now = new Date().toISOString()) {
      return selectOtherActiveBan.all(userId, scopeKey, now)
        .some(ban => ban.scope_key === 'network' || ban.scope_key === `guild:${guildId}`);
    },

    removeBan(scopeKey, userId) {
      return deleteBan.run(scopeKey, userId).changes > 0;
    },

    recordModerationAction({
      guildId,
      actorId,
      targetId = null,
      action,
      scope = 'server',
      reason = null,
      durationSeconds = null,
      affectedCount = null,
      result = 'success',
      details = {},
      createdAt = new Date().toISOString()
    }) {
      insertModerationAction.run({
        guildId,
        actorId,
        targetId,
        action,
        scope,
        reason,
        durationSeconds,
        affectedCount,
        result,
        detailsJson: JSON.stringify(details),
        createdAt
      });
    },

    claimMentionCooldown({ scope, userId, cooldownMs, now = Date.now() }) {
      if (
        typeof scope !== 'string' ||
        typeof userId !== 'string' ||
        !Number.isSafeInteger(cooldownMs) ||
        cooldownMs < 0 ||
        !Number.isSafeInteger(now)
      ) {
        throw new TypeError('Mention cooldown requires a scope, user ID, and non-negative integer times.');
      }

      return claimMentionCooldown({ scope, userId, cooldownMs, now });
    },

    releaseMentionCooldown({ scope, userId, claimedAt }) {
      return deleteMentionCooldown.run(scope, userId, claimedAt).changes > 0;
    },

    getPage(guildId, requestedPage, pageSize = 5) {
      const total = countMessages.get(guildId).total;
      const pageCount = Math.max(1, Math.ceil(total / pageSize));
      const page = Math.max(1, Math.min(requestedPage, pageCount));
      const messages = selectPage.all(guildId, pageSize, (page - 1) * pageSize);

      return { messages, page, pageCount, total, pageSize };
    },

    close() {
      database.close();
    }
  };
}

export function openMessageLogStore() {
  mkdirSync(path.dirname(databasePath), { recursive: true });

  const database = new Database(databasePath);
  database.pragma('journal_mode = WAL');
  database.pragma('foreign_keys = ON');
  return createMessageLogStore(database);
}
