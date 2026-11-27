import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { FAQ } from './lib/faq.js';

export const commands = [
  new SlashCommandBuilder()
    .setName('faq')
    .setDescription('Post a common answer')
    .addStringOption((o) =>
      o
        .setName('topic')
        .setDescription('Which answer')
        .setRequired(true)
        .addChoices(...FAQ.map((f) => ({ name: f.title, value: f.id }))),
    ),

  new SlashCommandBuilder()
    .setName('report-bug')
    .setDescription('Send a bug report to the team (takes about two minutes)'),

  new SlashCommandBuilder()
    .setName('digest')
    .setDescription('Show the community feedback digest')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addIntegerOption((o) => o.setName('days').setDescription('Window in days (default 7)').setMinValue(1).setMaxValue(30))
    .addBooleanOption((o) => o.setName('post').setDescription('Post it in the digest channel instead of only to you')),

  new SlashCommandBuilder()
    .setName('scan')
    .setDescription('Check how the safety filter scores a piece of text')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addStringOption((o) => o.setName('text').setDescription('Text to score').setRequired(true)),
].map((c) => c.toJSON());
