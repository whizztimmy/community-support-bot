// Bug report validation. A report reaches engineering only when someone else
// could reproduce it from the report alone; otherwise the user gets told
// exactly what is missing and can fix it in one step.

import { severity, tagThemes } from './themes.js';

const VAGUE = ['not working', 'doesnt work', 'does not work', 'broken', 'help', 'bug', 'issue', 'problem', 'error', 'fix it'];
const PLATFORM_RE = /\b(windows|win1[01]|mac ?os|macbook|mac|linux|ubuntu|debian|chrome|chromium|brave|edge|firefox|opera|android|ios|iphone|ipad|pixel|samsung)\b/i;

export const FIELDS = {
  summary: { label: 'What went wrong (one line)', min: 15, max: 120 },
  environment: { label: 'Device, OS and browser', min: 4, max: 120 },
  version: { label: 'App or extension version', min: 1, max: 40 },
  steps: { label: 'Steps to reproduce (one per line)', min: 10, max: 1000 },
  expectedActual: { label: 'Expected vs what actually happened', min: 15, max: 600 },
};

export function countSteps(steps) {
  return String(steps ?? '')
    .split(/\r?\n|(?:^|\s)\d+[.)]\s|->|→|;/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 3).length;
}

/**
 * @param {{summary:string, environment:string, version:string, steps:string, expectedActual:string}} r
 * @returns {{ ok: boolean, problems: string[], severity: 'high'|'medium'|'low', themes: string[] }}
 */
export function validateReport(r) {
  const problems = [];
  const summary = String(r.summary ?? '').trim();
  const norm = summary.toLowerCase().replace(/[^a-z ]/g, '').trim();

  if (summary.length < FIELDS.summary.min || VAGUE.includes(norm)) {
    problems.push('Summary is too vague. Say what you tried to do and what happened, e.g. "Desktop app shows Disconnected after waking from sleep".');
  }
  if (!PLATFORM_RE.test(r.environment ?? '')) {
    problems.push('Add your device and OS, plus the browser if you use the extension (e.g. "Windows 11, Chrome 131").');
  }
  if (!/\d/.test(r.version ?? '') && !/latest/i.test(r.version ?? '')) {
    problems.push('Add the app or extension version. It is in the app settings, or at chrome://extensions for the extension.');
  }
  if (countSteps(r.steps) < 2) {
    problems.push('Add at least two steps, one per line, starting from opening the app, so the team can reproduce it.');
  }
  if (String(r.expectedActual ?? '').trim().length < FIELDS.expectedActual.min) {
    problems.push('Describe what you expected and what actually happened, including any error text.');
  }

  const all = [summary, r.steps, r.expectedActual].join('\n');
  return { ok: problems.length === 0, problems, severity: severity(all), themes: tagThemes(all) };
}

export function reportId(now = new Date()) {
  const d = now.toISOString().slice(0, 10).replace(/-/g, '');
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `BUG-${d}-${rand}`;
}
