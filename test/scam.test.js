import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreMessage, extractLinks } from '../src/lib/scam.js';

const level = (text, meta) => scoreMessage(text, meta).level;
const ids = (text, meta) => scoreMessage(text, meta).reasons.map((r) => r.id);

test('ordinary support questions are allowed', () => {
  for (const text of [
    'My node is disconnected, how do I fix it?',
    'Network quality stuck at 0% since yesterday',
    'How do I link my Phantom wallet?',
    'thanks, the reload fixed it!',
    'Check the docs at https://grass-foundation.gitbook.io/grass-docs',
    'Claim is on https://app.grass.io under the Allocation tab',
  ]) {
    assert.equal(level(text), 'allow', text);
  }
});

test('safety reminders that mention seed phrases are not punished', () => {
  for (const text of [
    'Never share your seed phrase with anyone, admins will never DM you',
    "Don't send your recovery phrase to anyone who asks",
    'Nobody from the team will ask for your private key',
  ]) {
    const r = scoreMessage(text);
    assert.equal(r.level, 'allow', text);
    assert.ok(r.reasons.some((x) => x.id === 'safety-reminder'), text);
  }
});

test('requests for a seed phrase are removed', () => {
  const r = scoreMessage('Hi I am from support, DM me and verify your seed phrase so we can fix your points');
  assert.equal(r.level, 'remove');
  assert.ok(ids('please send your 12 word phrase to restore rewards').includes('requests-secret'));
});

test('lookalike claim domains seen in real phishing reports are removed', () => {
  // Domains reported by security vendors (PCRisk) and named by Grass itself.
  for (const text of [
    'Airdrop is live! claim now at https://claim-grassfoundation.pages.dev',
    'Season 2 checker: checker-grass.network connect your wallet',
    'vote for rewards at https://vote-getgrass.app before snapshot ends',
    'grass-airdrop.sbs claim your allocation',
  ]) {
    assert.equal(level(text), 'remove', text);
  }
});

test('obfuscation does not hide a seed phrase request', () => {
  assert.equal(level('send your s​eed phrase here to unlock'), 'review'); // zero-width char
  assert.ok(ids('verify your sееd phrase').includes('requests-secret')); // Cyrillic е
});

test('unicode homograph of the official domain is caught', () => {
  const r = scoreMessage('official claim: https://grаss.io/claim'); // Cyrillic а
  assert.ok(r.reasons.some((x) => x.id === 'homograph-domain'));
  assert.notEqual(r.level, 'allow');
});

test('off-platform support offers go to review, not removal', () => {
  assert.equal(level('I had the same issue, DM me and I can help'), 'review');
});

test('new accounts add weight only when something else is already suspicious', () => {
  assert.equal(level('hello everyone, just installed it', { accountAgeDays: 0 }), 'allow');
  const plain = scoreMessage('dm me for help').score;
  const fresh = scoreMessage('dm me for help', { accountAgeDays: 1 }).score;
  assert.equal(fresh, plain + 2);
});

test('staff are never scored', () => {
  assert.equal(level('connect your wallet at claim-grass.com', { isStaff: true }), 'allow');
});

test('link extraction deduplicates case variants and keeps paths', () => {
  const links = extractLinks('see HTTPS://Bit.ly/abc and https://bit.ly/abc');
  assert.equal(links.length, 1);
  assert.equal(links[0].host, 'bit.ly');
});

test('only the official Discord invite is allowed', () => {
  assert.equal(level('join us at discord.gg/getgrass'), 'allow');
  assert.ok(ids('join the real server discord.gg/grass-claims').includes('outside-invite'));
});
