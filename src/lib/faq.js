// FAQ answers. Every answer is sourced from public Grass docs or grass.io/learn
// articles (checked 2026-11-27); the source sits next to each entry so it can be
// rechecked when the product changes. Answers stay short and end by pointing to
// the official fix path, because a bot that guesses at account problems makes
// support work harder, not easier.

import { stems, matchPhrases } from './normalize.js';
import { looksLikeRequest } from './themes.js';

export const DASHBOARD = 'https://app.grass.io';

export const FAQ = [
  {
    id: 'network-zero',
    title: 'Network Quality shows 0%',
    triggers: ['0%', 'zero percent', 'network quality', 'network score', 'quality 0'],
    answer: [
      '0% almost always means the IP failed the residential check. Only home (residential) connections earn.',
      '1. Turn off any VPN, and proxy settings in your OS and browser.',
      '2. Check your IP on ip2location.com. It should say residential, not "Data Center".',
      '3. Restart the node and give it up to 15 minutes.',
      '4. Try mobile data. If only your Wi-Fi shows 0%, the cause is your ISP.',
    ],
    source: 'https://www.grass.io/learn/why-is-my-grass-network-quality-zero-percent/',
  },
  {
    id: 'connecting',
    title: 'Stuck on "Connecting" or disconnected',
    triggers: ['connecting', 'disconnect', 'not connect', 'offline', 'keeps dropping', 'node down', 'stuck on'],
    answer: [
      'First check the dashboard. If Network Quality is above 0% and points still go up, it is only a display glitch.',
      '1. Reload the app (right-click, Reload) and wait up to 15 minutes.',
      '2. Run one client per connection. Never run the desktop app and the extension together.',
      '3. Reinstall from grass.io/download. On Windows, end any leftover Grass processes first.',
      '4. Check your firewall and antivirus, then restart your router.',
    ],
    source: 'https://www.grass.io/learn/grass-stuck-on-connecting-here-s-the-fix/',
  },
  {
    id: 'points',
    title: 'Points not increasing',
    triggers: ['points not', 'not updating', 'points stuck', 'no points', 'missing points', 'points stop', 'points zero', 'not earning'],
    answer: [
      'Daily points are calculated from 00:00 UTC and take about 12 to 16 hours. Uptime points can dip or show zero during that window.',
      'Zero Network Points on a day with no routed traffic is normal. They come from a shared daily pool based on demand in your region.',
      'If uptime points still have not moved after a full day: reload, check your firewall, and run one client per connection.',
    ],
    source: 'https://www.grass.io/learn/grass-points-stopped-increasing-a-troubleshooting-checklist/',
  },
  {
    id: 'point-types',
    title: 'Uptime Points vs Network Points',
    triggers: ['uptime point', 'network point', 'difference between', 'tier', 'how are points', 'how do points', 'convert', 'conversion'],
    answer: [
      'Uptime Points come from time connected, referrals and milestone bonuses. Your tier rank uses Uptime Points only.',
      'Network Points come from a fixed daily pool, split by how much of your bandwidth was actually used.',
      'There is no fixed conversion from points to tokens or USDC. Rewards are set per season.',
    ],
    source: 'https://grass-foundation.gitbook.io/grass-docs/how-to-guide/grass-points',
  },
  {
    id: 'devices',
    title: 'Multiple devices on one connection',
    triggers: ['multiple device', 'two device', 'more device', 'same wifi', 'same network', 'second device', 'many device'],
    answer: [
      'Rewards are capped per internet connection, not per device. Two nodes on the same Wi-Fi share that connection\'s capacity.',
      'A phone on mobile data and a desktop on home broadband count as two separate networks.',
    ],
    source: 'https://www.grass.io/learn/how-to-set-up-grass-on-every-device-desktop-extension-and-android/',
  },
  {
    id: 'setup',
    title: 'Which devices are supported',
    triggers: ['install', 'download', 'supported', 'iphone', 'ios', 'linux', 'mac', 'android', 'which app', 'extension or desktop'],
    answer: [
      'Desktop app: Windows 10+, macOS 11+ (separate Apple Silicon and Intel builds), Ubuntu 24+. 32-bit systems cannot connect.',
      'Chrome extension: earns only while Chrome is open.',
      'Android 9+ with an up-to-date Android System WebView. There is no iOS app.',
      'Download only from grass.io/download.',
    ],
    source: 'https://www.grass.io/learn/how-to-set-up-grass-on-every-device-desktop-extension-and-android/',
  },
  {
    id: 'claim',
    title: 'Claiming Season 2 rewards',
    triggers: ['claim', 'allocation', 'season 2', 'stage 2', 'usdc', 'payout', 'airdrop', 'eligible'],
    answer: [
      'Season 2 rewards are paid in USDC and claimed from the Allocation tab on the dashboard at app.grass.io.',
      'Unclaimed rewards are forfeited after the deadline (reported as Jan 22, 2027). Check the dashboard for your exact window.',
      'Claims only ever happen on app.grass.io. No one from the team will DM you a claim link.',
    ],
    source: 'https://www.grass.io/learn/what-does-grass-actually-do-with-your-connection/',
  },
  {
    id: 'wallet',
    title: 'The Grass Wallet',
    triggers: ['grass wallet', 'wallet', 'withdraw', 'send to phantom', 'external wallet', 'passkey', 'export key'],
    answer: [
      'Every account has a built-in Grass Wallet on Solana. Its keys are held by Turnkey and Grass never has access. You approve transactions with a passkey.',
      'You can approve up to 20 external wallets (e.g. Phantom, Solflare) to send to. Each transfer costs about $0.15 plus the Solana network fee.',
      'Hardware wallets and dApp connections are not supported. Never enter an email code you did not request.',
    ],
    source: 'https://www.grass.io/learn/how-the-grass-wallet-works/',
  },
  {
    id: 'safety',
    title: 'Is it safe? What does it access?',
    triggers: ['safe', 'privacy', 'my data', 'malware', 'virus', 'legit', 'what does it access', 'permission'],
    answer: [
      'The node routes public web requests through your unused bandwidth. Grass states it does not access your files, browsing history, passwords or accounts.',
      'The extension asks for "read and change data on all websites" because it needs that permission to route requests.',
      'You can pause or uninstall at any time. Full details are on the official "Is Grass safe" page.',
    ],
    source: 'https://www.grass.io/learn/is-grass-safe-what-the-app-accesses-and-what-it-never-touches/',
  },
  {
    id: 'support',
    title: 'Contacting support',
    triggers: ['contact support', 'support ticket', 'live chat', 'talk to someone', 'need help with my account', 'no response'],
    answer: [
      'For anything about your own account, use the chat button on the dashboard at app.grass.io. Live chat runs Monday to Friday during support hours.',
      'Include a screenshot of the app, a screenshot of the dashboard and your device type. That saves a round of back and forth.',
      'Staff never DM first. Anyone who DMs you offering support is not staff.',
    ],
    source: 'https://www.grass.io/learn/grass-points-stopped-increasing-a-troubleshooting-checklist/',
  },
];

export const SAFETY_FOOTER = 'Unofficial helper bot. Staff never DM first or ask for your seed phrase, private key or email codes.';

/**
 * Best FAQ for a message, or null. Only fires for questions or problem
 * reports, and needs a trigger hit, so casual chat is left alone.
 */
export function matchFaq(text) {
  if (!looksLikeRequest(text)) return null;
  const s = stems(text);
  let best = null;
  for (const entry of FAQ) {
    const hits = matchPhrases(s, entry.triggers).length;
    if (hits > 0 && (!best || hits > best.hits)) best = { entry, hits };
  }
  return best?.entry ?? null;
}

export const faqById = (id) => FAQ.find((f) => f.id === id) ?? null;
