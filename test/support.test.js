import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stem } from '../src/lib/normalize.js';
import { tagThemes, severity, looksLikeRequest } from '../src/lib/themes.js';
import { matchFaq } from '../src/lib/faq.js';
import { validateReport, countSteps } from '../src/lib/escalation.js';
import { checkName } from '../src/lib/impersonation.js';
import { redact } from '../src/lib/redact.js';
import { buildDigest, formatDigest } from '../src/lib/digest.js';

test('stemmer joins word forms that exact matching used to miss', () => {
  // The original bug: "blocked" matched, "blocking" did not.
  assert.equal(stem('blocking'), stem('blocked'));
  assert.equal(stem('earnings'), stem('earning'));
  assert.equal(stem('updating'), stem('update'));
  assert.equal(stem('flagged'), stem('flag'));
});

test('severity treats "blocking" like "blocked"', () => {
  assert.equal(severity('this is blocking me from claiming'), 'high');
  assert.equal(severity('I am blocked from claiming'), 'high');
  assert.equal(severity('points not updating today'), 'medium');
  assert.equal(severity('just saying hi'), 'low');
});

test('themes are tagged from real complaint wording', () => {
  assert.equal(tagThemes('network quality stuck at 0% on my desktop')[0], 'connection');
  assert.ok(tagThemes('600 days of uptime and I only got a few dollars in USDC').includes('payout'));
  assert.ok(tagThemes('is it safe? does it sell my data?').includes('trust'));
  assert.deepEqual(tagThemes('good morning'), []);
});

test('FAQ answers questions and ignores chatter', () => {
  assert.equal(matchFaq('Why is my network quality 0%?')?.id, 'network-zero');
  assert.equal(matchFaq('app stuck on connecting since this morning, help?')?.id, 'connecting');
  assert.equal(matchFaq('my points are not updating')?.id, 'points');
  assert.equal(matchFaq('can I run it on my iphone?')?.id, 'setup');
  assert.equal(matchFaq('lol the network quality meme in general chat'), null);
  assert.ok(looksLikeRequest('my node keeps disconnecting'));
});

const good = {
  summary: 'Desktop app shows Disconnected after waking from sleep',
  environment: 'Windows 11, desktop app',
  version: '4.31.2',
  steps: '1. Open the desktop app\n2. Put the laptop to sleep for 10 min\n3. Wake it',
  expectedActual: 'Expected it to reconnect. It stays Disconnected until I restart it.',
};

test('a complete bug report passes', () => {
  const r = validateReport(good);
  assert.equal(r.ok, true, r.problems.join('; '));
  assert.ok(r.themes.includes('connection'));
});

test('bug reports without reproduction detail are bounced with specific fixes', () => {
  const r = validateReport({ summary: 'not working', environment: 'my pc', version: '', steps: 'it broke', expectedActual: 'fix' });
  assert.equal(r.ok, false);
  assert.equal(r.problems.length, 5);
  assert.match(r.problems[2], /chrome:\/\/extensions/);
});

test('step counting understands lines, numbers and arrows', () => {
  assert.equal(countSteps('open app -> click claim -> error'), 3);
  assert.equal(countSteps('1. open 2. click claim'), 2);
  assert.equal(countSteps('it broke'), 1);
});

test('impersonation catches copied and lookalike staff names', () => {
  const staff = ['Andrej', 'GrassMod Lena'];
  assert.equal(checkName('Andrej', staff).severity, 'high');
  assert.equal(checkName('Andrej_', staff).severity, 'high');
  assert.equal(checkName('Grass Support', staff).severity, 'high');
  assert.equal(checkName('Grаss Suppоrt', staff).severity, 'high'); // Cyrillic letters
  assert.equal(checkName('Admin Help', staff).severity, 'medium');
  assert.equal(checkName('modesto', staff).flag, false);
  assert.equal(checkName('Tunde', staff).flag, false);
});

test('redaction strips links, mentions, emails and wallets', () => {
  const out = redact('mail me a@b.com, see https://x.y/z, <@123456> wallet 7EcDhSYGxXyscszYEp35KHN8vvw3svAuLKTzXwCFLtV');
  assert.doesNotMatch(out, /a@b|https|123456|7EcD/);
});

test('digest compares weeks and surfaces new themes', () => {
  const now = Date.UTC(2026, 10, 30);
  const day = 864e5;
  const ev = (daysAgo, themes, sev = 'medium') => ({ ts: now - daysAgo * day, themes, severity: sev, snippet: themes.join('+') });
  const events = [
    ev(1, ['connection']), ev(2, ['connection']), ev(3, ['connection'], 'high'), ev(9, ['connection']),
    ev(2, ['wallet']), ev(4, ['wallet']),
    ev(10, ['points']),
  ];
  const d = buildDigest(events, now);
  assert.equal(d.total, 5);
  assert.equal(d.themes[0].id, 'connection');
  assert.equal(d.themes[0].deltaPct, 200);
  assert.deepEqual(d.emerging, ['Wallet linking']);
  assert.deepEqual(d.fading, ['Points not updating or missing']);
  const text = formatDigest(d);
  assert.ok(text.length <= 2000);
  assert.match(text, /New this week/);
});

test('problem statements without a question mark still get an answer', () => {
  assert.equal(matchFaq('desktop app keeps showing disconnected after sleep')?.id, 'connecting');
  assert.equal(matchFaq('my network quality has been 0% for two days')?.id, 'network-zero');
});

test('greetings are not high severity', () => {
  assert.equal(severity('good morning everyone'), 'low');
});

test('a short staff name plus a role word is high severity', () => {
  assert.equal(checkName('Lena Official', ['Lena']).severity, 'high');
  assert.equal(checkName('Lena', ['Andrej']).flag, false);
});
