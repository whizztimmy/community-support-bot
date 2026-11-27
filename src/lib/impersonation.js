// Flags members whose display name copies a staff member or claims a staff role.
// This only ever flags for a human: renaming or removing someone is a
// moderator's call, because real users are sometimes called "Admin".

import { canonicalName } from './normalize.js';
import { BRAND_WORDS } from '../config.js';

const ROLE_WORDS_LONG = ['admin', 'support', 'moderator', 'official', 'helpdesk', 'customercare', 'customerservice'];
const ROLE_WORDS_SHORT = ['mod', 'team', 'staff', 'help'];

export function levenshtein(a, b) {
  if (a === b) return 0;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length];
}

/**
 * @param {string} displayName
 * @param {string[]} staffNames
 * @returns {{ flag: boolean, severity: 'high'|'medium'|'none', reasons: string[] }}
 */
export function checkName(displayName, staffNames = []) {
  const name = canonicalName(displayName);
  const reasons = [];
  let severity = 'none';
  if (!name) return { flag: false, severity, reasons };

  for (const staff of staffNames) {
    const s = canonicalName(staff);
    if (!s) continue;
    if (name === s) {
      reasons.push(`same name as staff member "${staff}"`);
      severity = 'high';
    } else if (s.length >= 5 && (levenshtein(name, s) <= 2 || name.includes(s))) {
      reasons.push(`looks like staff member "${staff}"`);
      severity = 'high';
    }
  }

  const tokens = String(displayName).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const roleHit =
    ROLE_WORDS_LONG.find((w) => name.includes(w)) ?? ROLE_WORDS_SHORT.find((w) => tokens.includes(w));
  if (roleHit) {
    const brandHit = BRAND_WORDS.some((b) => name.includes(b));
    // Short staff names ("Lena") are too common to flag alone, but
    // "Lena Official" or "Lena Support" is a classic impersonation pattern.
    const staffHit = staffNames.find((st) => {
      const s = canonicalName(st);
      return s.length >= 3 && name.includes(s);
    });
    if (brandHit) reasons.push(`claims to be "${roleHit}" for the project`);
    else if (staffHit) reasons.push(`staff name "${staffHit}" plus the role word "${roleHit}"`);
    else reasons.push(`uses the role word "${roleHit}"`);
    if (severity === 'none') severity = brandHit || staffHit ? 'high' : 'medium';
  }

  return { flag: reasons.length > 0, severity, reasons };
}
