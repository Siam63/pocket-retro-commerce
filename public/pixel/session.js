const storageKey = 'pocket-retro-pixel-v1';
const historyLimit = 30;
export const containsPrivateDetails = question => /\b(?:\d[ -]?){12,19}\b|[\w.+-]+@[\w.-]+\.\w{2,}|\border\s*#\s*\d/i.test(question);

export function readHistory(storage) {
  try {
    const records = JSON.parse(storage.getItem(storageKey) || '[]');
    return Array.isArray(records) ? records.filter(record => record && typeof record.question === 'string' &&
      record.question.length <= 500 && !containsPrivateDetails(record.question) &&
      (record.id === null || typeof record.id === 'string')).slice(-historyLimit) : [];
  } catch { return []; }
}

export function saveHistory(storage, records) {
  try {
    if (records.length) storage.setItem(storageKey, JSON.stringify(records.slice(-historyLimit)));
    else storage.removeItem(storageKey);
  } catch { /* Session storage can be disabled by the browser. */ }
}

export function supportLink(email, question) {
  if (!/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(email)) return '/contact';
  const subject = encodeURIComponent('Pocket Retro Support Inquiry');
  const body = encodeURIComponent(("Hi Pocket Retro,\n\nI have the following question:\n\n" + question + "\n\nThank you!").toWellFormed());
  return 'mailto:' + email + '?subject=' + subject + '&body=' + body;
}
