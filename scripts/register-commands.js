// Registers slash commands for one guild (instant, unlike global commands).
// Usage: npm run register
import { REST, Routes } from 'discord.js';
import { config } from '../src/config.js';
import { commands } from '../src/commands.js';

if (!config.token || !config.clientId || !config.guildId) {
  console.error('Set DISCORD_TOKEN, CLIENT_ID and GUILD_ID in .env first.');
  process.exit(1);
}

const rest = new REST().setToken(config.token);
await rest.put(Routes.applicationGuildCommands(config.clientId, config.guildId), { body: commands });
console.log(`Registered ${commands.length} commands in guild ${config.guildId}.`);
