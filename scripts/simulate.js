// Runs the sample messages through the exact pipeline the bot uses and prints
// what the bot would do. No Discord token needed.
// Usage: npm run simulate            (readable report)
//        npm run simulate -- --json  (machine-readable, used for the write-up page)

import { readFileSync } from 'node:fs';
import { processMessage } from '../src/lib/pipeline.js';
import { checkName } from '../src/lib/impersonation.js';
import { validateReport } from '../src/lib/escalation.js';
import { buildDigest, formatDigest } from '../src/lib/digest.js';
import { config } from '../src/config.js';

const sample = JSON.parse(readFileSync(new URL('../data/sample-messages.json', import.meta.url), 'utf8'));
const DAY = 864e5;
const now = Date.now();
const asJson = process.argv.includes('--json');

const messages = sample.messages.map((m) => {
  const r = processMessage(
    {
      content: m.content,
      channelKind: m.channel === 'general' ? 'other' : m.channel,
      accountAgeDays: m.accountAgeDays ?? 120,
      ts: now - m.daysAgo * DAY - 3600_000,
    },
    config.moderation,
  );
  return { ...m, result: r };
});

const events = messages.map((m) => m.result.feedback).filter(Boolean);
const digest = buildDigest(events, now);
const members = sample.members.map((name) => ({ name, ...checkName(name, sample.staffNames) }));
const reports = sample.bugReports.map(({ label, ...r }) => ({ label, ...validateReport(r) }));

if (asJson) {
  console.log(JSON.stringify({ messages, members, reports, digest, digestText: formatDigest(digest) }, null, 2));
  process.exit(0);
}

const pad = (s, n) => String(s).padEnd(n).slice(0, n);
const action = (r) => {
  if (r.moderation.level === 'remove') return 'REMOVE + timeout';
  if (r.moderation.level === 'review') return 'flag for mod';
  if (r.faq) return `FAQ: ${r.faq.id}`;
  return r.feedback ? 'log feedback' : '-';
};

console.log('\nMESSAGES');
console.log(`${pad('day', 4)} ${pad('channel', 9)} ${pad('score', 5)} ${pad('action', 22)} message`);
for (const m of messages) {
  console.log(`${pad(`-${m.daysAgo}`, 4)} ${pad(m.channel, 9)} ${pad(m.result.moderation.score, 5)} ${pad(action(m.result), 22)} ${m.content.slice(0, 70)}`);
  for (const reason of m.result.moderation.reasons.filter((x) => x.weight > 0)) {
    console.log(`${' '.repeat(42)}+${reason.weight} ${reason.id}: ${reason.detail}`);
  }
}

const counts = messages.reduce((a, m) => ((a[action(m.result).split(':')[0]] = (a[action(m.result).split(':')[0]] ?? 0) + 1), a), {});
console.log('\nTotals:', counts);

console.log('\nMEMBER NAMES (staff: ' + sample.staffNames.join(', ') + ')');
for (const m of members) console.log(`${pad(m.name, 16)} ${pad(m.flag ? m.severity : 'ok', 7)} ${m.reasons.join('; ')}`);

console.log('\nBUG REPORTS');
for (const r of reports) {
  console.log(`${r.label}: ${r.ok ? `accepted (severity ${r.severity})` : 'bounced back to the user'}`);
  for (const p of r.problems) console.log(`  - ${p}`);
}

console.log('\nWEEKLY DIGEST (as posted to the product channel)\n');
console.log(formatDigest(digest));
