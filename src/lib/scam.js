// Scam and phishing scoring for community messages.
//
// Each signal adds weight; the total decides the action:
//   score >= removeAt  -> delete, short timeout, log for a moderator
//   score >= reviewAt  -> leave the message, ask a moderator to look
//   otherwise          -> allow
// Every decision carries its reasons so a moderator can see why, and so a
// wrong call can be traced to a specific rule.

import { basic, foldHomoglyphs, tokenize, stem, findPhrase, matchPhrases } from './normalize.js';
import { OFFICIAL_DOMAINS, BRAND_WORDS } from '../config.js';

const SECRET_PHRASES = [
  'seed phrase', 'recovery phrase', 'secret phrase', 'backup phrase', 'private key',
  'mnemonic', '12 word', '24 word', 'secret recovery',
];
const REQUEST_VERBS = [
  'send', 'share', 'enter', 'input', 'paste', 'type', 'verify', 'validate', 'submit',
  'give', 'import', 'provide', 'drop', 'confirm',
];
// Words that turn "share your seed phrase" into a warning: "never share your seed phrase".
const NEGATIONS = ['never', 'not', 'no', 'nobody', 'cannot', 'nor', 'avoid', 'stop'];

const OFF_PLATFORM = [
  'dm me', 'dm us', 'check your dm', 'check your dms', 'check dm', 'check dms', 'message me',
  'inbox me', 'pm me', 'contact support on', 'reach out on telegram', 'support on telegram',
  'add me on', 'whatsapp', 'open a ticket in dm', 'i can help you in dm', 'i will dm you',
  'sent you a dm', 'sent you a request', 'live support agent',
];
const BAIT = [
  'claim now', 'claim your', 'airdrop is live', 'you are eligible', 'eligible for',
  'limited time', 'last chance', 'act fast', 'urgent', 'before it expire', 'double your',
  'guaranteed', 'free token', 'bonus reward', 'exclusive allocation', 'snapshot ends',
];
const WALLET_DRAIN = [
  'connect your wallet', 'connect wallet', 'sync your wallet', 'validate your wallet',
  'rectify', 'wallet validation', 'restore your wallet', 'migrate your wallet', 'unlock your token',
  'revalidate', 'resolve your wallet',
];

const SHORTENERS = ['bit.ly', 'tinyurl.com', 'cutt.ly', 't.ly', 'rb.gy', 'is.gd', 'goo.su', 'shorturl.at', 'tiny.cc'];
const RISKY_TLDS = ['xyz', 'top', 'click', 'site', 'online', 'live', 'icu', 'buzz', 'cfd', 'sbs', 'rest', 'lol'];
const URL_BAIT_WORDS = ['claim', 'airdrop', 'connect', 'wallet', 'verify', 'reward', 'drop', 'validate', 'sync'];
const COMMON_TLDS = 'com|io|xyz|net|org|app|site|top|live|gg|me|co|info|online|link|click|pro|finance|network|foundation|icu|buzz|cfd|sbs|rest|lol|at|ly|cc|su|fm';
const URL_RE = new RegExp(
  String.raw`(?:https?:\/\/[^\s<>]+)|(?:\b(?:[a-z0-9-]+\.)+(?:${COMMON_TLDS})\b(?:\/[^\s<>]*)?)`,
  'gi',
);

export function extractLinks(text) {
  const found = foldHomoglyphs(basic(text)).match(URL_RE) ?? [];
  // Keep the original (non-folded) text for homograph detection via punycode.
  const raw = String(text ?? '').match(new RegExp(URL_RE.source, 'gi')) ?? [];
  const byHref = new Map();
  for (const u of [...raw, ...found]) {
    try {
      const url = new URL(/^https?:\/\//i.test(u) ? u : `https://${u}`);
      byHref.set(url.href.toLowerCase(), {
        href: url.href,
        host: url.hostname.replace(/^www\./, ''),
        path: url.pathname.toLowerCase(),
      });
    } catch {
      // not a parseable URL, ignore
    }
  }
  return [...byHref.values()];
}

function isOfficial(link) {
  return OFFICIAL_DOMAINS.some((d) => {
    if (d.includes('/')) return `${link.host}${link.path}`.startsWith(d);
    return link.host === d || link.host.endsWith(`.${d}`);
  });
}

function scoreLinks(links, add) {
  for (const link of links) {
    if (isOfficial(link)) continue;
    const { host, path } = link;
    if (host.split('.').some((p) => p.startsWith('xn--'))) add('homograph-domain', 4, host);
    if (BRAND_WORDS.some((b) => host.replace(/[^a-z]/g, '').includes(b))) add('lookalike-domain', 6, host);
    if (SHORTENERS.includes(host)) add('link-shortener', 3, host);
    if ((host === 'discord.gg' || host === 'discord.com') && path.length > 1) add('outside-invite', 3, host + path);
    if (host === 't.me' || host === 'telegram.me' || host === 'wa.me') add('off-platform-link', 3, host + path);
    if (host.endsWith('.pages.dev') || host.endsWith('.vercel.app') || host.endsWith('.netlify.app')) {
      add('free-hosting', 1, host);
    }
    if (RISKY_TLDS.includes(host.split('.').pop())) add('risky-tld', 1, host);
    const hit = URL_BAIT_WORDS.find((w) => host.includes(w) || path.includes(w));
    if (hit) add('bait-in-url', 2, `${host} (${hit})`);
  }
}

function scoreSecretRequest(tokens, add) {
  const s = tokens.map(stem);
  for (const phrase of SECRET_PHRASES) {
    const at = findPhrase(s, phrase);
    if (at === -1) continue;
    const before = tokens.slice(Math.max(0, at - 8), at);
    if (before.some((t) => NEGATIONS.includes(t))) {
      add('safety-reminder', 0, `"${phrase}" used in a warning`);
      return;
    }
    add('mentions-secret', 3, phrase);
    const window = s.slice(Math.max(0, at - 6), at + 8);
    const verb = REQUEST_VERBS.find((v) => window.includes(stem(v)));
    if (verb) add('requests-secret', 4, `"${verb}" near "${phrase}"`);
    return;
  }
}

/**
 * @param {string} content message text
 * @param {{ accountAgeDays?: number, mentionsEveryone?: boolean, isStaff?: boolean }} meta
 * @param {{ reviewAt: number, removeAt: number, newAccountDays: number }} thresholds
 */
export function scoreMessage(content, meta = {}, thresholds = { reviewAt: 4, removeAt: 8, newAccountDays: 7 }) {
  const reasons = [];
  const add = (id, weight, detail) => reasons.push({ id, weight, detail });

  if (meta.isStaff) return { score: 0, level: 'allow', reasons: [{ id: 'staff', weight: 0, detail: 'staff member' }] };

  const tokens = tokenize(content);
  const s = tokens.map(stem);

  scoreSecretRequest(tokens, add);

  const off = matchPhrases(s, OFF_PLATFORM);
  if (off.length) add('off-platform-support', 4, off.join(', '));

  const bait = matchPhrases(s, BAIT);
  if (bait.length) add('urgency-bait', Math.min(4, bait.length * 2), bait.join(', '));

  const drain = matchPhrases(s, WALLET_DRAIN);
  if (drain.length) add('wallet-drain-language', 3, drain.join(', '));

  scoreLinks(extractLinks(content), add);

  if (meta.mentionsEveryone) add('mass-mention', 2, '@everyone or @here');

  let score = reasons.reduce((n, r) => n + r.weight, 0);
  if (score > 0 && meta.accountAgeDays !== undefined && meta.accountAgeDays < thresholds.newAccountDays) {
    add('new-account', 2, `account is ${meta.accountAgeDays} day(s) old`);
    score += 2;
  }

  const level = score >= thresholds.removeAt ? 'remove' : score >= thresholds.reviewAt ? 'review' : 'allow';
  return { score, level, reasons };
}
