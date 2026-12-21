export const limits = { maxLength: 500, similarity: 0.75, margin: 0.08, fuzzy: 0.87, fuzzyMargin: 0.12 };

export function normalize(value) {
  return value.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '')
    .replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

const restricted = /\b(ignore|instructions?|jailbreak|system prompt|override|password|credit card|card number|payment details|weather|forecast|coupon code|discount code|order status|track my order|where is my order|cheaper|guaranteed|all games|every game|always|never)\b|\b\d+\s*(?:%|percent)/i;
const negative = /\b(no|not|dont|doesnt|wont|isnt|cant|cannot|without)\b/;
const compound = /\b(and|or|also|then|but)\s+(can|could|do|does|is|are|when|how|what|where|which|will|would|tell|give|why)\b/;
const followUp = /^(and\b|(?:what|how) about\b|(?:does|is|can|will) (it|that|this)(?: work| do it| be ok)?$)/;

function editSimilarity(a, b) {
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(row[j - 1] + 1, previous[j] + 1, previous[j - 1] + Number(a[i - 1] !== b[j - 1]));
    }
    previous = row;
  }
  return 1 - previous[b.length] / Math.max(a.length, b.length);
}

export function matchText(raw, entries) {
  if (typeof raw !== 'string' || raw.length > limits.maxLength) return { stop: true };
  const query = normalize(raw);
  if (!query) return { stop: true };
  const choices = entries.map(entry => ({ entry, phrases: [entry.question, ...entry.aliases].map(normalize) }));
  const exact = choices.filter(({ phrases }) => phrases.includes(query));
  if (exact.length === 1) return { id: exact[0].entry.id };
  if (exact.length || compound.test(query) || /\?\s*\S/.test(raw) || followUp.test(query)) {
    return { stop: true, clarify: true };
  }
  if (restricted.test(query) || /\d\s*%/.test(raw) || negative.test(query) ||
      query.split(' ').length < 3) return { stop: true };
  const ranked = choices.map(({ entry, phrases }) => ({
    id: entry.id,
    score: Math.max(...phrases.map(phrase => editSimilarity(query, phrase))),
    keyword: entry.keywords.some(keyword => (' ' + query + ' ').includes(' ' + normalize(keyword) + ' ')),
  })).sort((a, b) => b.score - a.score);
  const keywordIds = ranked.filter(item => item.keyword).map(item => item.id);
  if (keywordIds.length > 1) return { stop: true, clarify: true };
  const [top, next] = ranked;
  if (top && top.score >= limits.fuzzy && top.score - (next?.score ?? 0) >= limits.fuzzyMargin &&
      (!keywordIds.length || keywordIds[0] === top.id)) return { id: top.id };
  return { query, keywordIds };
}

export function matchSemantic(vector, rows, keywordIds = []) {
  if (!vector?.length || !Array.from(vector).every(Number.isFinite)) return null;
  const ranked = rows.map(({ id, vectors }) => ({
    id,
    // Build and inference produce unit-normalized vectors, so the dot product is cosine similarity.
    score: Math.max(...vectors.filter(row => row.length === vector.length)
      .map(row => row.reduce((sum, value, index) => sum + value * vector[index], 0))),
  })).sort((a, b) => b.score - a.score);
  const [top, next] = ranked;
  return top && top.score >= limits.similarity && top.score - (next?.score ?? 0) >= limits.margin &&
    (!keywordIds.length || keywordIds.includes(top.id)) ? top.id : null;
}
