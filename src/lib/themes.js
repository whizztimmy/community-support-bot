// Tags support and feedback messages with themes and a severity, so recurring
// problems can be counted week over week instead of remembered.

import { stems, matchPhrases, tokenize } from './normalize.js';

export const THEMES = [
  {
    id: 'connection',
    label: 'Disconnects and network score',
    phrases: [
      'disconnect', 'not connect', 'offline', 'network score', 'network quality', '0%', 'zero percent',
      'connection', 'keeps dropping', 'uptime', 'node down', 'not running',
    ],
  },
  {
    id: 'points',
    label: 'Points not updating or missing',
    phrases: [
      'points', 'point not', 'earning', 'not updating', 'stuck at', 'missing points', 'epoch',
      'leaderboard', 'reward rate', 'multiplier', 'referral', 'tier',
    ],
  },
  {
    id: 'payout',
    label: 'Payout value below expectations',
    phrases: [
      'payout', 'usdc', 'only got', 'only received', 'cents', 'few dollars', 'worth it', 'waste of time',
      'not worth', 'how much', 'convert to', 'conversion', 'points to token',
    ],
  },
  {
    id: 'airdrop',
    label: 'Airdrop, claims and eligibility',
    phrases: ['airdrop', 'claim', 'eligible', 'eligibility', 'allocation', 'token', 'unlock', 'vesting', 'snapshot', 'checker'],
  },
  {
    id: 'account',
    label: 'Login, OTP and account flags',
    phrases: [
      'login', 'log in', 'sign in', 'otp', 'verification code', 'magic link', 'password', 'banned',
      'flagged', 'suspended', 'multiple account', 'locked out', 'email not',
    ],
  },
  {
    id: 'wallet',
    label: 'Wallet linking',
    phrases: ['wallet', 'phantom', 'solflare', 'backpack', 'solana', 'link wallet', 'wrong address', 'change wallet'],
  },
  {
    id: 'install',
    label: 'Extension and desktop app',
    phrases: [
      'extension', 'desktop app', 'install', 'chrome', 'brave', 'edge', 'macos', 'mac', 'linux', 'ubuntu',
      'windows', 'android', 'ios', 'mobile app', 'update the app', 'crash', 'reinstall',
    ],
  },
  {
    id: 'trust',
    label: 'Trust, privacy and safety of sharing',
    phrases: ['safe', 'privacy', 'my data', 'bandwidth', 'malware', 'virus', 'legit', 'trust', 'isp', 'residential ip', 'security'],
  },
  {
    id: 'scam',
    label: 'Scams and impersonation reports',
    phrases: ['scam', 'scammer', 'fake', 'phishing', 'drained', 'impersonat', 'hacked', 'stolen', 'fraud'],
  },
  {
    id: 'support',
    label: 'Support responsiveness',
    phrases: ['no response', 'no reply', 'ticket', 'support team', 'waiting for', 'nobody answer', 'ignored', 'days ago'],
  },
  {
    id: 'praise',
    label: 'Positive feedback',
    phrases: ['love', 'great', 'awesome', 'works well', 'thank you', 'thanks', 'easy to', 'smooth', 'amazing'],
  },
];

const HIGH = [
  'blocked', 'can not access', 'cannot access', 'locked out', 'lost all', 'lost my', 'drained', 'stolen',
  'hacked', 'banned', 'all my points', 'every user', 'since the update', 'data loss',
];
const MEDIUM = [
  'not working', 'not updating', 'stuck', 'error', 'fail', 'disconnect', 'crash', 'wrong', 'missing',
  '0%', 'quality 0', 'zero percent', 'keeps showing', 'does not', 'not show',
];

export function tagThemes(text) {
  const s = stems(text);
  return THEMES.map((t) => ({ id: t.id, hits: matchPhrases(s, t.phrases).length }))
    .filter((t) => t.hits > 0)
    .sort((a, b) => b.hits - a.hits)
    .map((t) => t.id);
}

export function severity(text) {
  const s = stems(text);
  if (matchPhrases(s, HIGH).length) return 'high';
  if (matchPhrases(s, MEDIUM).length) return 'medium';
  return 'low';
}

const QUESTION_START = ['how', 'why', 'what', 'when', 'where', 'which', 'can', 'is', 'are', 'does'];

/**
 * True for questions ("how do I install on linux") and problem reports
 * ("app keeps showing disconnected"), false for chatter that happens to use
 * a product word ("lol the network quality meme").
 */
export function looksLikeRequest(text) {
  if (String(text).includes('?')) return true;
  if (QUESTION_START.includes(tokenize(text)[0])) return true;
  return severity(text) !== 'low';
}

export const themeLabel = (id) => THEMES.find((t) => t.id === id)?.label ?? id;
