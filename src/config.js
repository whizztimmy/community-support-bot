// Runtime configuration. Everything comes from the environment so the same
// build runs in a test server and a real one. Run with: node --env-file=.env

const list = (v) => (v ? v.split(',').map((s) => s.trim()).filter(Boolean) : []);
const num = (v, d) => (v === undefined || v === '' ? d : Number(v));

export const config = {
  token: process.env.DISCORD_TOKEN,
  clientId: process.env.CLIENT_ID,
  guildId: process.env.GUILD_ID,

  channels: {
    modLog: process.env.MODLOG_CHANNEL_ID,
    escalations: process.env.ESCALATION_CHANNEL_ID,
    digest: process.env.DIGEST_CHANNEL_ID,
    support: list(process.env.SUPPORT_CHANNEL_IDS),
    feedback: list(process.env.FEEDBACK_CHANNEL_IDS),
  },

  staffRoleIds: list(process.env.STAFF_ROLE_IDS),
  staffNames: list(process.env.STAFF_NAMES),

  moderation: {
    reviewAt: num(process.env.REVIEW_THRESHOLD, 4),
    removeAt: num(process.env.REMOVE_THRESHOLD, 8),
    timeoutMinutes: num(process.env.TIMEOUT_MINUTES, 30),
    newAccountDays: num(process.env.NEW_ACCOUNT_DAYS, 7),
  },

  faq: {
    userCooldownMs: 10 * 60 * 1000,
    channelCooldownMs: 2 * 60 * 1000,
  },

  digest: {
    weekday: 1, // Monday
    hourUtc: 9,
  },

  dataFile: process.env.DATA_FILE || 'data/feedback-store.json',
};

// Links that are never treated as suspicious. Subdomains are included; entries
// with a path only allow that path. Taken from the channel list on grass.io
// (checked 2026-11-27). Keep this short: every entry is a hole in the filter.
export const OFFICIAL_DOMAINS = [
  'grass.io',
  'getgrass.io',
  'grassfoundation.io',
  'grass-foundation.gitbook.io',
  'discord.gg/getgrass',
  'discord.gg/8nxzrj9ayn',
  't.me/grassannouncementschannel',
  'reddit.com/r/grass_io',
  'x.com',
  'twitter.com',
  'youtube.com',
  'solscan.io',
  'phantom.com',
  'phantom.app',
  'solflare.com',
  'ip2location.com',
];

export const BRAND_WORDS = ['grass', 'wynd', 'getgrass'];
