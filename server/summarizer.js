// Local, deterministic extractive summarizer. Pure function, no I/O.
// Swap this module for an LLM-backed version without touching routes or frontend.

export const MAX_SUMMARY_CHARS = 600;

const STOPWORDS = new Set(
  ('a an and are as at be but by for from has have he her his i if in into is it its of on or our ' +
    'she so than that the their them then there these they this to was we were what when which who ' +
    'will with you your not no can could would should do does did been being also just more most ' +
    'other some such only own same too very').split(' ')
);

function words(sentence) {
  return sentence.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? [];
}

function truncate(text, max = MAX_SUMMARY_CHARS) {
  const chars = Array.from(text);
  if (chars.length <= max) return text;
  const cut = chars.slice(0, max - 1).join('');
  const lastSpace = cut.lastIndexOf(' ');
  const base = lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut;
  return base.replace(/[\s,;:.!?-]+$/, '') + '…';
}

export function summarize(text) {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';

  const sentences = clean.split(/(?<=[.!?])\s+/).filter(Boolean);
  if (sentences.length <= 3) return truncate(clean);

  const freq = new Map();
  for (const s of sentences) {
    for (const w of words(s)) {
      if (!STOPWORDS.has(w)) freq.set(w, (freq.get(w) ?? 0) + 1);
    }
  }

  const scored = sentences.map((sentence, index) => {
    const ws = words(sentence);
    const total = ws.reduce((sum, w) => sum + (freq.get(w) ?? 0), 0);
    // Slightly favour longer sentences so fragments don't dominate.
    return { sentence, index, score: ws.length ? total / Math.sqrt(ws.length) : 0 };
  });

  const take = sentences.length > 5 ? 3 : 2;
  const picked = scored
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, take)
    .sort((a, b) => a.index - b.index)
    .map((s) => s.sentence);

  return truncate(picked.join(' '));
}
