// Weekly "voice of the community" digest for the product team.
// Compares the last N days to the N days before, so the team sees what is
// rising, not only what is loud.

import { themeLabel } from './themes.js';

const DAY = 24 * 60 * 60 * 1000;

/**
 * @param {Array<{ts:number, themes:string[], severity:string, snippet:string, link?:string}>} events
 */
export function buildDigest(events, now = Date.now(), days = 7) {
  const start = now - days * DAY;
  const prevStart = start - days * DAY;
  const current = events.filter((e) => e.ts >= start && e.ts < now);
  const previous = events.filter((e) => e.ts >= prevStart && e.ts < start);

  const count = (list) => {
    const m = new Map();
    for (const e of list) for (const t of e.themes) m.set(t, (m.get(t) ?? 0) + 1);
    return m;
  };
  const cur = count(current);
  const prev = count(previous);

  const themes = [...cur.entries()]
    .map(([id, n]) => {
      const p = prev.get(id) ?? 0;
      const sevRank = { high: 0, medium: 1, low: 2 };
      // Prefer messages where this is the main theme, so overlapping themes
      // do not show the same quote twice.
      const examples = current
        .filter((e) => e.themes.includes(id))
        .sort(
          (a, b) =>
            Number(b.themes[0] === id) - Number(a.themes[0] === id) ||
            sevRank[a.severity] - sevRank[b.severity] ||
            b.ts - a.ts,
        )
        .slice(0, 2)
        .map((e) => ({ snippet: e.snippet, link: e.link, severity: e.severity }));
      return {
        id,
        label: themeLabel(id),
        count: n,
        previous: p,
        deltaPct: p === 0 ? null : Math.round(((n - p) / p) * 100),
        high: current.filter((e) => e.themes.includes(id) && e.severity === 'high').length,
        examples,
      };
    })
    .sort((a, b) => b.count - a.count);

  return {
    from: new Date(start).toISOString().slice(0, 10),
    to: new Date(now).toISOString().slice(0, 10),
    total: current.length,
    previousTotal: previous.length,
    highSeverity: current.filter((e) => e.severity === 'high').length,
    themes,
    emerging: themes.filter((t) => t.previous === 0 && t.count >= 2).map((t) => t.label),
    fading: [...prev.keys()].filter((id) => !cur.has(id)).map(themeLabel),
  };
}

function trend(t) {
  if (t.deltaPct === null) return 'new';
  if (t.deltaPct > 0) return `▲ ${t.deltaPct}%`;
  if (t.deltaPct < 0) return `▼ ${Math.abs(t.deltaPct)}%`;
  return 'flat';
}

/** Plain Discord markdown, kept under the 2000 character message limit. */
export function formatDigest(d, limit = 1990) {
  const lines = [
    `**Community digest ${d.from} to ${d.to}**`,
    `${d.total} tagged messages (prev. ${d.previousTotal}), ${d.highSeverity} high severity.`,
    '',
  ];
  if (d.emerging.length) lines.push(`**New this week:** ${d.emerging.join(', ')}`, '');
  lines.push('**Top themes**');
  for (const t of d.themes.slice(0, 6)) {
    lines.push(`• **${t.label}**: ${t.count} (${trend(t)})${t.high ? `, ${t.high} high` : ''}`);
    for (const ex of t.examples) lines.push(`  > ${ex.snippet}${ex.link ? ` [jump](${ex.link})` : ''}`);
  }
  if (d.fading.length) lines.push('', `**Quiet this week:** ${d.fading.join(', ')}`);
  lines.push('', '_Snippets are redacted. No usernames are stored._');

  let out = lines.join('\n');
  while (out.length > limit && lines.length > 4) {
    const i = lines.findLastIndex((l) => l.startsWith('  > '));
    if (i === -1) break;
    lines.splice(i, 1);
    out = lines.join('\n');
  }
  return out.slice(0, limit);
}
