// Phase L: Legal Lifecycle & Knowledge Linking (Version History, Line Diff, Superseded Links, Related Knowledge, Review Cycle)
// Pure, framework-free ES module for LawLand.

/**
 * Builds a bounded, sanitized revision snapshot for an article or document.
 */
export function buildVersionEntry({
  title = '',
  summary = '',
  body = '',
  editorName = 'ผู้ดูแลระบบ',
  note = 'ปรับปรุงเนื้อหา',
  editedAt = new Date().toISOString().slice(0, 10),
} = {}) {
  return {
    title: String(title || '').trim().slice(0, 200),
    summary: String(summary || '').trim().slice(0, 400),
    body: String(body || '').trim().slice(0, 12000),
    editorName: String(editorName || 'ผู้ดูแลระบบ').trim().slice(0, 80),
    note: String(note || 'ปรับปรุงเนื้อหา').trim().slice(0, 200),
    editedAt: String(editedAt || '').trim().slice(0, 32),
  };
}

/**
 * Computes a compact line-by-line diff between previous and next text.
 */
export function computeLineDiff(prevText = '', nextText = '') {
  const prevLines = String(prevText || '').replace(/\r\n/g, '\n').split('\n').map((l) => l.trim()).filter(Boolean);
  const nextLines = String(nextText || '').replace(/\r\n/g, '\n').split('\n').map((l) => l.trim()).filter(Boolean);

  const prevSet = new Set(prevLines);
  const nextSet = new Set(nextLines);
  const diff = [];

  for (const line of prevLines) {
    if (!nextSet.has(line)) diff.push({ type: 'removed', text: line });
  }
  for (const line of nextLines) {
    if (prevSet.has(line)) {
      diff.push({ type: 'same', text: line });
    } else {
      diff.push({ type: 'added', text: line });
    }
  }
  return diff;
}

/**
 * Resolves a replacement document or URL when a document is repealed or amended.
 */
export function resolveSupersededTarget(doc, allDocs = []) {
  if (!doc || typeof doc !== 'object') return null;
  const status = String(doc.legalStatus || '').trim().toLowerCase();
  if (status !== 'repealed' && status !== 'amended') return null;

  const list = Array.isArray(allDocs) ? allDocs : [];
  if (doc.replacedById) {
    const matched = list.find((item) => item && item.id === doc.replacedById);
    if (matched) {
      return {
        status,
        targetId: matched.id,
        targetTitle: String(matched.title || matched.name || 'ฉบับปัจจุบัน'),
        targetUrl: String(matched.url || ''),
      };
    }
  }

  const rawUrl = String(doc.replacedByUrl || '').trim();
  if (/^https?:\/\//i.test(rawUrl)) {
    const matchedByUrl = list.find((item) => item && String(item.url || '').trim() === rawUrl);
    return {
      status,
      targetId: matchedByUrl?.id || '',
      targetTitle: String(matchedByUrl?.title || matchedByUrl?.name || 'เอกสารฉบับใหม่ที่ใช้แทน'),
      targetUrl: rawUrl,
    };
  }

  return null;
}

/**
 * Finds related documents and articles based on shared tags, category, and title keywords.
 */
export function findRelatedKnowledge(target, { docs = [], articles = [] } = {}, limit = 3) {
  if (!target || typeof target !== 'object') return [];
  const targetId = String(target.id || '');
  const targetTags = new Set(
    (Array.isArray(target.tags) ? target.tags : [])
      .map((t) => String(t || '').trim().toLocaleLowerCase('th'))
      .filter(Boolean)
  );
  const targetCat = String(target.category || target.kind || '').trim().toLocaleLowerCase('th');
  const titleWords = String(target.title || '')
    .toLocaleLowerCase('th')
    .split(/[\s\-·/(),:]+/)
    .filter((w) => w.length >= 3);

  const scoreItem = (item, kind) => {
    if (!item || String(item.id || '') === targetId) return 0;
    if (item.status === 'draft' || item.status === 'trashed') return 0;
    let score = 0;
    const itemTags = (Array.isArray(item.tags) ? item.tags : [])
      .map((t) => String(t || '').trim().toLocaleLowerCase('th'));
    for (const tg of itemTags) {
      if (targetTags.has(tg)) score += 4;
    }
    const itemCat = String(item.category || item.kind || '').trim().toLocaleLowerCase('th');
    if (targetCat && itemCat && itemCat === targetCat) score += 2;
    const hay = String(item.title || item.name || '').toLocaleLowerCase('th');
    for (const w of titleWords) {
      if (hay.includes(w)) score += 1;
    }
    if (String(item.legalStatus || '').toLowerCase() === 'repealed') score = Math.max(0, score - 3);
    return score;
  };

  const candidates = [];
  for (const d of Array.isArray(docs) ? docs : []) {
    const s = scoreItem(d, 'doc');
    if (s > 0) candidates.push({ kind: 'doc', id: d.id, title: d.title || d.name, url: d.url || '', score: s });
  }
  for (const a of Array.isArray(articles) ? articles : []) {
    const s = scoreItem(a, 'article');
    if (s > 0) candidates.push({ kind: 'article', id: a.id, title: a.title, score: s });
  }

  return candidates
    .sort((a, b) => b.score - a.score || String(a.title || '').localeCompare(String(b.title || ''), 'th'))
    .slice(0, Math.max(1, limit));
}

/**
 * Classifies documents/articles whose reviewDueDate (YYYY-MM-DD) is overdue or due within withinDays.
 */
export function findDueForReview(items = [], referenceDateIso = new Date().toISOString().slice(0, 10), withinDays = 30) {
  const refMs = Date.parse(String(referenceDateIso || '').slice(0, 10));
  if (!Number.isFinite(refMs)) return { overdue: [], dueSoon: [] };
  const windowMs = Math.max(0, Number(withinDays) || 0) * 86400000;

  const overdue = [];
  const dueSoon = [];

  for (const item of Array.isArray(items) ? items : []) {
    if (!item || typeof item !== 'object') continue;
    if (item.status === 'trashed') continue;
    const dueStr = String(item.reviewDueDate || '').trim().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dueStr)) continue;
    const dueMs = Date.parse(dueStr);
    if (!Number.isFinite(dueMs)) continue;

    const daysDiff = Math.round((dueMs - refMs) / 86400000);
    const record = {
      id: item.id || '',
      title: String(item.title || item.name || 'ไม่มีชื่อเรื่อง'),
      reviewDueDate: dueStr,
      daysDiff,
      itemKind: item.body !== undefined ? 'article' : 'doc',
    };
    if (dueMs < refMs) {
      overdue.push(record);
    } else if (dueMs - refMs <= windowMs) {
      dueSoon.push(record);
    }
  }

  overdue.sort((a, b) => a.daysDiff - b.daysDiff);
  dueSoon.sort((a, b) => a.daysDiff - b.daysDiff);
  return { overdue, dueSoon };
}
