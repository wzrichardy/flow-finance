/**
 * Smart Categories (V3) — merchant → category memory + suggestions.
 * Suggests, never overrides; learns from user corrections via CategoryRule entity.
 */
import { base44 } from '@/api/base44Client';

let _rules = null;
let _loading = null;

export async function loadRules() {
  if (_rules) return _rules;
  if (_loading) return _loading;
  _loading = base44.entities.CategoryRule.list('-count', 200)
    .then(list => { _rules = list || []; return _rules; })
    .catch(() => { _rules = []; return _rules; });
  return _loading;
}

export function invalidateRules() { _rules = null; }

/** Returns the best matching category suggestion for a merchant/description. */
export async function suggestCategory(merchant, description) {
  if (!merchant && !description) return null;
  const rules = await loadRules();
  const key = (merchant || description || '').toLowerCase().trim();
  if (!key) return null;
  // exact merchant match first, then partial
  let best = rules.find(r => (r.merchant || '').toLowerCase() === key);
  if (!best) best = rules.find(r => key.includes((r.merchant || '').toLowerCase()) || (r.merchant || '').toLowerCase().includes(key));
  if (!best) return null;
  return { category: best.category, confidence: best.confidence ?? Math.min(0.9, 0.5 + best.count * 0.05) };
}

/** Records/confirms a merchant→category mapping (after user confirms a transaction). */
export async function learnCategory(merchant, category) {
  if (!merchant || !category) return;
  const m = merchant.toLowerCase().trim();
  try {
    const rules = await loadRules();
    const existing = rules.find(r => (r.merchant || '').toLowerCase() === m);
    if (existing) {
      if (existing.category === category) {
        await base44.entities.CategoryRule.update(existing.id, { count: (existing.count || 1) + 1, confidence: Math.min(0.97, (existing.confidence || 0.5) + 0.02) });
      } else {
        // override: user correction wins
        await base44.entities.CategoryRule.update(existing.id, { category, count: (existing.count || 1) + 1, confidence: 0.85 });
      }
    } else {
      await base44.entities.CategoryRule.create({ merchant: m, category, count: 1, confidence: 0.6 });
    }
    invalidateRules();
  } catch {}
}
