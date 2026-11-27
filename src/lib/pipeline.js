// One function decides what happens to a message. The Discord bot and the
// offline simulator both call it, so what the simulator shows is what the bot does.

import { scoreMessage } from './scam.js';
import { matchFaq } from './faq.js';
import { tagThemes, severity } from './themes.js';
import { redact } from './redact.js';

/**
 * @param {object} msg
 * @param {string} msg.content
 * @param {'support'|'feedback'|'other'} msg.channelKind
 * @param {boolean} [msg.isStaff]
 * @param {number} [msg.accountAgeDays]
 * @param {boolean} [msg.mentionsEveryone]
 * @param {number} [msg.ts]
 * @param {string} [msg.link]
 * @param {object} thresholds moderation thresholds from config
 */
export function processMessage(msg, thresholds) {
  const moderation = scoreMessage(
    msg.content,
    { isStaff: msg.isStaff, accountAgeDays: msg.accountAgeDays, mentionsEveryone: msg.mentionsEveryone },
    thresholds,
  );

  // A removed message gets no FAQ reply and is not counted as feedback.
  if (moderation.level === 'remove') return { moderation, faq: null, feedback: null };

  const faq = msg.channelKind === 'support' && !msg.isStaff ? matchFaq(msg.content) : null;

  let feedback = null;
  if (msg.channelKind !== 'other' && !msg.isStaff) {
    const themes = tagThemes(msg.content);
    if (themes.length) {
      feedback = {
        ts: msg.ts ?? Date.now(),
        themes,
        severity: severity(msg.content),
        snippet: redact(msg.content),
        link: msg.link,
      };
    }
  }

  return { moderation, faq, feedback };
}
