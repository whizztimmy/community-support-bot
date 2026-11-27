// Discord wiring. All decisions live in src/lib; this file only turns them
// into Discord actions (delete, timeout, reply, log, modal).

import {
  Client, GatewayIntentBits, Events, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
  ModalBuilder, TextInputBuilder, TextInputStyle, PermissionFlagsBits, MessageFlags,
} from 'discord.js';
import { config } from './config.js';
import { processMessage } from './lib/pipeline.js';
import { scoreMessage } from './lib/scam.js';
import { checkName } from './lib/impersonation.js';
import { faqById, SAFETY_FOOTER } from './lib/faq.js';
import { validateReport, reportId, FIELDS } from './lib/escalation.js';
import { buildDigest, formatDigest } from './lib/digest.js';
import { themeLabel } from './lib/themes.js';
import { redact } from './lib/redact.js';
import { Store } from './lib/store.js';

const DAY = 24 * 60 * 60 * 1000;
const COLORS = { remove: 0xd64545, review: 0xe0a030, info: 0x3b82f6, ok: 0x2f9e6e, high: 0xd64545, medium: 0xe0a030, low: 0x6b7280 };
const EPHEMERAL = { flags: MessageFlags.Ephemeral };

if (!config.token) {
  console.error('DISCORD_TOKEN is not set. Copy .env.example to .env, or run `npm run simulate` to try it offline.');
  process.exit(1);
}

const store = new Store(config.dataFile);
const faqCooldown = new Map(); // `${userId}:${faqId}` or `${channelId}:${faqId}` -> timestamp
const pendingReports = new Map(); // userId -> { values, at }

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
  ],
});

// ---------- helpers ----------

const isStaff = (member) =>
  !!member &&
  (member.roles.cache.some((r) => config.staffRoleIds.includes(r.id)) ||
    member.permissions.has(PermissionFlagsBits.ManageMessages));

function channelKind(channel) {
  const ids = [channel.id, channel.parentId].filter(Boolean);
  if (ids.some((id) => config.channels.support.includes(id))) return 'support';
  if (ids.some((id) => config.channels.feedback.includes(id))) return 'feedback';
  return 'other';
}

async function sendTo(channelId, payload) {
  if (!channelId) return null;
  const ch = await client.channels.fetch(channelId).catch(() => null);
  return ch?.isTextBased() ? ch.send(payload) : null;
}

const reasonLines = (reasons) =>
  reasons.filter((r) => r.weight > 0).map((r) => `\`+${r.weight}\` ${r.id}: ${r.detail}`).join('\n') || 'none';

const button = (id, label, style = ButtonStyle.Secondary) => new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style);

function faqEmbed(entry) {
  return new EmbedBuilder()
    .setColor(COLORS.info)
    .setTitle(entry.title)
    .setDescription(entry.answer.join('\n'))
    .addFields({ name: 'Source', value: entry.source })
    .setFooter({ text: `${SAFETY_FOOTER} Still stuck? Use /report-bug.` });
}

function onCooldown(message, entry) {
  const now = Date.now();
  const userKey = `${message.author.id}:${entry.id}`;
  const chanKey = `${message.channelId}:${entry.id}`;
  if (now - (faqCooldown.get(userKey) ?? 0) < config.faq.userCooldownMs) return true;
  if (now - (faqCooldown.get(chanKey) ?? 0) < config.faq.channelCooldownMs) return true;
  faqCooldown.set(userKey, now);
  faqCooldown.set(chanKey, now);
  return false;
}

// ---------- messages ----------

client.on(Events.MessageCreate, async (message) => {
  if (message.author.bot || !message.inGuild()) return;

  const staff = isStaff(message.member);
  const result = processMessage(
    {
      content: message.content,
      channelKind: channelKind(message.channel),
      isStaff: staff,
      accountAgeDays: Math.floor((Date.now() - message.author.createdTimestamp) / DAY),
      mentionsEveryone: message.mentions.everyone,
      ts: message.createdTimestamp,
      link: message.url,
    },
    config.moderation,
  );
  const { moderation, faq, feedback } = result;

  if (moderation.level === 'remove') return handleRemoval(message, moderation);
  if (moderation.level === 'review') await flagForReview(message, moderation);

  if (feedback) store.addEvent(feedback);

  if (faq && !onCooldown(message, faq)) {
    await message.reply({ embeds: [faqEmbed(faq)], allowedMentions: { repliedUser: false } }).catch(() => {});
  }
});

async function handleRemoval(message, moderation) {
  const { member, author, channel } = message;
  await message.delete().catch(() => {});
  let timedOut = false;
  if (member?.moderatable) {
    timedOut = await member
      .timeout(config.moderation.timeoutMinutes * 60 * 1000, `Safety filter: ${moderation.reasons.map((r) => r.id).join(', ')}`)
      .then(() => true)
      .catch(() => false);
  }

  const notice = await channel
    .send(`A message was removed by the safety filter. Reminder: team members never DM first and never ask for your seed phrase.`)
    .catch(() => null);
  if (notice) setTimeout(() => notice.delete().catch(() => {}), 15_000);

  const embed = new EmbedBuilder()
    .setColor(COLORS.remove)
    .setTitle(`Removed message (score ${moderation.score})`)
    .addFields(
      { name: 'Author', value: `${author.tag} (${author.id})`, inline: true },
      { name: 'Channel', value: `<#${channel.id}>`, inline: true },
      { name: 'Timeout', value: timedOut ? `${config.moderation.timeoutMinutes} min` : 'not applied', inline: true },
      { name: 'Why', value: reasonLines(moderation.reasons).slice(0, 1024) },
      { name: 'Content', value: `\`\`\`${message.content.slice(0, 1000).replace(/`/g, "'")}\`\`\`` },
    )
    .setTimestamp();
  const row = new ActionRowBuilder().addComponents(
    button(`mod-untimeout:${author.id}`, 'False positive: lift timeout'),
    button('mod-dismiss', 'Confirmed', ButtonStyle.Success),
  );
  await sendTo(config.channels.modLog, { embeds: [embed], components: [row] });
}

async function flagForReview(message, moderation) {
  const embed = new EmbedBuilder()
    .setColor(COLORS.review)
    .setTitle(`Needs review (score ${moderation.score})`)
    .setURL(message.url)
    .addFields(
      { name: 'Author', value: `${message.author.tag} (${message.author.id})`, inline: true },
      { name: 'Channel', value: `<#${message.channelId}>`, inline: true },
      { name: 'Why', value: reasonLines(moderation.reasons).slice(0, 1024) },
      { name: 'Content', value: `\`\`\`${message.content.slice(0, 1000).replace(/`/g, "'")}\`\`\`` },
    )
    .setTimestamp();
  const row = new ActionRowBuilder().addComponents(
    button(`mod-delete:${message.channelId}:${message.id}`, 'Delete message', ButtonStyle.Danger),
    button(`mod-timeout:${message.author.id}:${message.channelId}:${message.id}`, 'Delete and time out', ButtonStyle.Danger),
    button('mod-dismiss', 'Looks fine'),
  );
  await sendTo(config.channels.modLog, { embeds: [embed], components: [row] });
}

// ---------- impersonation ----------

async function checkMember(member) {
  if (isStaff(member)) return;
  const result = checkName(member.displayName, config.staffNames);
  if (!result.flag) return;
  const embed = new EmbedBuilder()
    .setColor(result.severity === 'high' ? COLORS.remove : COLORS.review)
    .setTitle(`Possible impersonation (${result.severity})`)
    .addFields(
      { name: 'Member', value: `${member.user.tag} (${member.id})`, inline: true },
      { name: 'Display name', value: member.displayName, inline: true },
      { name: 'Account age', value: `${Math.floor((Date.now() - member.user.createdTimestamp) / DAY)} days`, inline: true },
      { name: 'Why', value: result.reasons.join('\n') },
    )
    .setTimestamp();
  const row = new ActionRowBuilder().addComponents(
    button(`mod-resetnick:${member.id}`, 'Reset nickname', ButtonStyle.Danger),
    button('mod-dismiss', 'Looks fine'),
  );
  await sendTo(config.channels.modLog, { embeds: [embed], components: [row] });
}

client.on(Events.GuildMemberAdd, (member) => checkMember(member).catch(console.error));
client.on(Events.GuildMemberUpdate, (before, after) => {
  if (before.displayName !== after.displayName) checkMember(after).catch(console.error);
});

// ---------- bug reports ----------

function bugModal(prefill = {}) {
  const modal = new ModalBuilder().setCustomId('bug-report').setTitle('Report a bug');
  const rows = Object.entries(FIELDS).map(([key, f]) => {
    const input = new TextInputBuilder()
      .setCustomId(key)
      .setLabel(f.label)
      .setStyle(key === 'steps' || key === 'expectedActual' ? TextInputStyle.Paragraph : TextInputStyle.Short)
      .setMaxLength(f.max)
      .setRequired(true);
    if (key === 'steps') input.setPlaceholder('1. Open the desktop app\n2. Put the laptop to sleep\n3. Wake it, status stays Disconnected');
    if (prefill[key]) input.setValue(prefill[key].slice(0, f.max));
    return new ActionRowBuilder().addComponents(input);
  });
  return modal.addComponents(...rows);
}

async function handleBugSubmit(interaction) {
  const values = Object.fromEntries(Object.keys(FIELDS).map((k) => [k, interaction.fields.getTextInputValue(k)]));
  const check = validateReport(values);

  if (!check.ok) {
    pendingReports.set(interaction.user.id, { values, at: Date.now() });
    return interaction.reply({
      ...EPHEMERAL,
      content: `Almost there. The team needs a bit more to reproduce this:\n${check.problems.map((p) => `• ${p}`).join('\n')}`,
      components: [new ActionRowBuilder().addComponents(button('bug-retry', 'Edit my report', ButtonStyle.Primary))],
    });
  }

  pendingReports.delete(interaction.user.id);
  const id = reportId();
  const embed = new EmbedBuilder()
    .setColor(COLORS[check.severity])
    .setTitle(`${id}: ${values.summary}`)
    .addFields(
      { name: 'Severity', value: check.severity, inline: true },
      { name: 'Themes', value: check.themes.map(themeLabel).join(', ') || 'none', inline: true },
      { name: 'Reporter', value: `${interaction.user.tag} (${interaction.user.id})`, inline: true },
      { name: 'Environment', value: values.environment, inline: true },
      { name: 'Version', value: values.version, inline: true },
      { name: 'Steps to reproduce', value: values.steps.slice(0, 1024) },
      { name: 'Expected vs actual', value: values.expectedActual.slice(0, 1024) },
    )
    .setTimestamp();

  const posted = await sendTo(config.channels.escalations, { embeds: [embed] });
  if (posted) await posted.startThread({ name: id }).catch(() => {});
  store.addEvent({
    ts: Date.now(),
    themes: check.themes.length ? check.themes : ['support'],
    severity: check.severity,
    snippet: redact(values.summary),
    link: posted?.url,
  });

  return interaction.reply({
    ...EPHEMERAL,
    content: `Thanks, your report is logged as **${id}**. The team may reply in this server. Nobody from the team will DM you first.`,
  });
}

// ---------- interactions ----------

client.on(Events.InteractionCreate, async (interaction) => {
  try {
    if (interaction.isChatInputCommand()) return await onCommand(interaction);
    if (interaction.isModalSubmit() && interaction.customId === 'bug-report') return await handleBugSubmit(interaction);
    if (interaction.isButton()) return await onButton(interaction);
  } catch (err) {
    console.error(err);
    const reply = { ...EPHEMERAL, content: 'Something went wrong on my side. A moderator has the logs.' };
    if (interaction.isRepliable()) {
      await (interaction.replied || interaction.deferred ? interaction.followUp(reply) : interaction.reply(reply)).catch(() => {});
    }
  }
});

async function onCommand(interaction) {
  switch (interaction.commandName) {
    case 'faq': {
      const entry = faqById(interaction.options.getString('topic', true));
      return interaction.reply({ embeds: [faqEmbed(entry)] });
    }
    case 'report-bug':
      return interaction.showModal(bugModal());
    case 'digest': {
      const days = interaction.options.getInteger('days') ?? 7;
      const text = formatDigest(buildDigest(store.events, Date.now(), days));
      if (interaction.options.getBoolean('post')) {
        await sendTo(config.channels.digest, { content: text });
        return interaction.reply({ ...EPHEMERAL, content: 'Digest posted.' });
      }
      return interaction.reply({ ...EPHEMERAL, content: text });
    }
    case 'scan': {
      const r = scoreMessage(interaction.options.getString('text', true), {}, config.moderation);
      return interaction.reply({
        ...EPHEMERAL,
        content: `**${r.level}** (score ${r.score}, review at ${config.moderation.reviewAt}, remove at ${config.moderation.removeAt})\n${reasonLines(r.reasons)}`,
      });
    }
  }
}

async function onButton(interaction) {
  const [action, ...args] = interaction.customId.split(':');

  if (action === 'bug-retry') {
    const pending = pendingReports.get(interaction.user.id);
    return interaction.showModal(bugModal(pending?.values));
  }

  if (!action.startsWith('mod-')) return;
  if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageMessages)) {
    return interaction.reply({ ...EPHEMERAL, content: 'Moderators only.' });
  }

  const guild = interaction.guild;
  let outcome;
  switch (action) {
    case 'mod-delete': {
      const [channelId, messageId] = args;
      const ch = await guild.channels.fetch(channelId).catch(() => null);
      await ch?.messages.delete(messageId).catch(() => {});
      outcome = 'deleted the message';
      break;
    }
    case 'mod-timeout': {
      const [userId, channelId, messageId] = args;
      const ch = await guild.channels.fetch(channelId).catch(() => null);
      await ch?.messages.delete(messageId).catch(() => {});
      const member = await guild.members.fetch(userId).catch(() => null);
      await member?.timeout(config.moderation.timeoutMinutes * 60 * 1000, `Moderator ${interaction.user.tag}`).catch(() => {});
      outcome = `deleted the message and timed out the member for ${config.moderation.timeoutMinutes} min`;
      break;
    }
    case 'mod-untimeout': {
      const member = await guild.members.fetch(args[0]).catch(() => null);
      await member?.timeout(null, `False positive, cleared by ${interaction.user.tag}`).catch(() => {});
      outcome = 'marked a false positive and lifted the timeout (add the case to the tests)';
      break;
    }
    case 'mod-resetnick': {
      const member = await guild.members.fetch(args[0]).catch(() => null);
      await member?.setNickname(`Member ${args[0].slice(-4)}`, `Impersonation, by ${interaction.user.tag}`).catch(() => {});
      outcome = 'reset the nickname';
      break;
    }
    default:
      outcome = 'dismissed';
  }

  const embed = EmbedBuilder.from(interaction.message.embeds[0]).addFields({
    name: 'Handled',
    value: `${interaction.user} ${outcome} <t:${Math.floor(Date.now() / 1000)}:R>`,
  });
  return interaction.update({ embeds: [embed], components: [] });
}

// ---------- weekly digest ----------

function startDigestSchedule() {
  const tick = async () => {
    const now = new Date();
    if (now.getUTCDay() !== config.digest.weekday || now.getUTCHours() !== config.digest.hourUtc) return;
    const key = now.toISOString().slice(0, 10);
    if (store.getState('lastDigest') === key) return;
    store.setState('lastDigest', key);
    await sendTo(config.channels.digest, { content: formatDigest(buildDigest(store.events)) });
  };
  setInterval(() => tick().catch(console.error), 10 * 60 * 1000);
}

client.once(Events.ClientReady, (c) => {
  console.log(`Logged in as ${c.user.tag}. Watching ${config.channels.support.length} support and ${config.channels.feedback.length} feedback channels.`);
  startDigestSchedule();
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    store.save();
    client.destroy();
    process.exit(0);
  });
}

client.login(config.token);
