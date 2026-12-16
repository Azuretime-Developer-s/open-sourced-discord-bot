import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { MessageFlags } from 'discord.js';
import {
  createMessageLogsCommand,
  createNavigationRow,
  messageLogsCommandData,
  handleMessageLogsButton
} from './message-logs.js';

describe('message log navigation', () => {
  it('shows the five navigation controls and disables backward navigation on page one', () => {
    const row = createNavigationRow('user-1', 1, 2).toJSON();

    assert.deepEqual(
      row.components.map(({ label }) => label),
      ['First', 'Previous', '1 / 2', 'Next', 'Last']
    );
    assert.deepEqual(
      row.components.map(({ disabled }) => disabled),
      [true, true, true, false, false]
    );
  });

  it('disables forward navigation on the last page', () => {
    const row = createNavigationRow('user-1', 2, 2).toJSON();

    assert.deepEqual(
      row.components.map(({ disabled }) => disabled),
      [false, false, true, true, true]
    );
  });

  it('limits the slash command to administrators and rejects other users privately', async () => {
    let response;
    const command = createMessageLogsCommand({});
    const interaction = {
      inGuild: () => true,
      memberPermissions: { has: () => false },
      reply: async value => {
        response = value;
      }
    };

    await command.execute(interaction);

    assert.equal(messageLogsCommandData.toJSON().default_member_permissions, '8');
    assert.equal(response.flags, MessageFlags.Ephemeral);
    assert.match(response.content, /Only server administrators/);
  });

  it('rejects navigation from a stale message-log view when the feature is disabled', async () => {
    let response;
    const interaction = {
      customId: 'message-logs:12345678901234567:1:first',
      reply: async value => {
        response = value;
      }
    };

    const handled = await handleMessageLogsButton(interaction, {}, false);

    assert.equal(handled, true);
    assert.equal(response.flags, MessageFlags.Ephemeral);
    assert.match(response.content, /disabled in the bot configuration/);
  });
});
