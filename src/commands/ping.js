import { AttachmentBuilder, EmbedBuilder, SlashCommandBuilder } from 'discord.js';
import { existsSync } from 'node:fs';
import { cpus, freemem, platform, release, totalmem } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = fileURLToPath(new URL('../../', import.meta.url));
const localAvatarPath = path.join(projectRoot, 'assets', 'bot-avatar.png');

function formatBytes(bytes) {
  return `${(bytes / 1024 ** 3).toFixed(2)} GiB`;
}

function formatUptime(seconds) {
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor((seconds % 86_400) / 3_600);
  const minutes = Math.floor((seconds % 3_600) / 60);
  const remainingSeconds = Math.floor(seconds % 60);
  return `${days}d ${hours}h ${minutes}m ${remainingSeconds}s`;
}

export const pingCommand = {
  data: new SlashCommandBuilder()
    .setName('ping')
    .setDescription('Show bot latency and runtime details'),

  async execute(interaction) {
    await interaction.deferReply();

    const cpu = cpus()[0];
    const runtime = process.versions.bun
      ? `Bun ${process.versions.bun}`
      : `Node.js ${process.versions.node}`;
    const avatar = existsSync(localAvatarPath)
      ? new AttachmentBuilder(localAvatarPath, { name: 'bot-avatar.png' })
      : null;
    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle('Bot status')
      .setDescription('Latency and host specifications')
      .addFields(
        {
          name: 'Interaction latency',
          value: `${Date.now() - interaction.createdTimestamp} ms`,
          inline: true
        },
        {
          name: 'Gateway latency',
          value: `${Math.round(interaction.client.ws.ping)} ms`,
          inline: true
        },
        {
          name: 'Bot uptime',
          value: formatUptime(process.uptime()),
          inline: true
        },
        {
          name: 'System',
          value: `${platform()} ${release()} (${process.arch})`,
          inline: true
        },
        {
          name: 'CPU',
          value: `${cpu?.model ?? 'Unknown'} (${cpus().length} logical cores)`,
          inline: true
        },
        {
          name: 'Memory',
          value: `${formatBytes(totalmem() - freemem())} used / ${formatBytes(totalmem())} total`,
          inline: true
        },
        {
          name: 'Bot process memory',
          value: `${formatBytes(process.memoryUsage().rss)} RSS`,
          inline: true
        },
        {
          name: 'Runtime',
          value: runtime,
          inline: true
        }
      )
      .setFooter({ text: `Requested by ${interaction.user.username}` });

    if (avatar) {
      embed.setThumbnail('attachment://bot-avatar.png');
    } else {
      const profileImage = interaction.client.user.displayAvatarURL();
      if (profileImage) embed.setThumbnail(profileImage);
    }

    await interaction.editReply({
      embeds: [embed],
      files: avatar ? [avatar] : []
    });
  }
};
