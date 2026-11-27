// Text normalization shared by every classifier.
// Scammers dodge keyword filters with zero-width characters, Cyrillic lookalikes
// and leetspeak, so everything is folded to a plain form before matching.

const ZERO_WIDTH = /[​-‏⁠﻿­]/g;

const HOMOGLYPHS = {
  а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', і: 'i', ј: 'j',
  ѕ: 's', ԁ: 'd', ɡ: 'g', ӏ: 'l', α: 'a', ο: 'o', ν: 'v', ρ: 'p', ε: 'e',
  к: 'k', м: 'm', т: 't', н: 'h', в: 'b',
};

const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's', '!': 'i', '|': 'l' };

/** Lowercase, NFKC, strip invisible characters, expand negative contractions. */
export function basic(text) {
  return String(text ?? '')
    .normalize('NFKC')
    .replace(ZERO_WIDTH, '')
    .toLowerCase()
    .replace(/\bcan['’]t\b/g, 'cannot')
    .replace(/\bwon['’]t\b/g, 'will not')
    .replace(/n['’]t\b/g, ' not');
}

export function foldHomoglyphs(s) {
  return [...s].map((c) => HOMOGLYPHS[c] ?? c).join('');
}

export function deLeet(s) {
  return [...s].map((c) => LEET[c] ?? c).join('');
}

/** Aggressive form for comparing display names: no separators, no leetspeak. */
export function canonicalName(name) {
  return deLeet(foldHomoglyphs(basic(name))).replace(/[^a-z0-9]/g, '');
}

export function tokenize(text) {
  return foldHomoglyphs(basic(text)).split(/[^a-z0-9%]+/).filter(Boolean);
}

/**
 * Small suffix stemmer. It exists because exact keyword matching missed real
 * cases: "blocked" matched a rule but "blocking" did not, so the most urgent
 * ticket sorted to the bottom of the queue.
 */
export function stem(word) {
  let w = word;
  if (w.length <= 3) return w;
  // 1. plural: "earnings" -> "earning", "issues" -> "issue"
  if (w.endsWith('s') && !w.endsWith('ss') && w.length - 1 >= 3) w = w.slice(0, -1);
  // 2. verb endings: "earning" -> "earn", "flagged" -> "flag"
  for (const suf of ['ing', 'ed', 'er']) {
    if (!w.endsWith(suf)) continue;
    const base = w.slice(0, -suf.length);
    if (base.length < 3) break;
    w = /([^aeiouls])\1$/.test(base) ? base.slice(0, -1) : base;
    break;
  }
  // 3. silent e: "update" and "updating" both become "updat"
  if (w.length > 3 && w.endsWith('e')) w = w.slice(0, -1);
  return w;
}

export function stems(text) {
  return tokenize(text).map(stem);
}

const phraseCache = new Map();
function phraseStems(phrase) {
  if (!phraseCache.has(phrase)) phraseCache.set(phrase, stems(phrase));
  return phraseCache.get(phrase);
}

/** Index of the first occurrence of `phrase` in a stemmed token list, or -1. */
export function findPhrase(tokenStems, phrase) {
  const p = phraseStems(phrase);
  if (p.length === 0) return -1;
  outer: for (let i = 0; i + p.length <= tokenStems.length; i++) {
    for (let j = 0; j < p.length; j++) if (tokenStems[i + j] !== p[j]) continue outer;
    return i;
  }
  return -1;
}

/** Phrases from `list` that appear in the stemmed tokens. */
export function matchPhrases(tokenStems, list) {
  return list.filter((p) => findPhrase(tokenStems, p) !== -1);
}
