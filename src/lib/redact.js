// Feedback snippets leave the support channel (into the weekly digest), so
// anything that identifies a person or wallet is stripped first.

const PATTERNS = [
  [/https?:\/\/\S+/gi, '[link]'],
  [/<@[!&]?\d+>/g, '[user]'],
  [/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]'],
  [/\b0x[a-fA-F0-9]{40}\b/g, '[wallet]'],
  [/\b[1-9A-HJ-NP-Za-km-z]{32,44}\b/g, '[wallet]'],
  [/\b(?:\d[ -]?){9,}\b/g, '[number]'],
];

export function redact(text, maxLength = 160) {
  let out = String(text ?? '');
  for (const [re, label] of PATTERNS) out = out.replace(re, label);
  out = out.replace(/\s+/g, ' ').trim();
  return out.length > maxLength ? `${out.slice(0, maxLength - 1).trimEnd()}…` : out;
}
