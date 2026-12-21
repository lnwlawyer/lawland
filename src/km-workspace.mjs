// Phase C: Cloud-Synced Personal Workspace & Knowledge Articles (Case Briefs / SOP / FAQ)
// Pure, framework-free ES module for LawLand KM.

export const ARTICLE_KIND_LABELS = Object.freeze({
  'case-brief': 'สรุปคำพิพากษาฎีกา',
  sop: 'คู่มือปฏิบัติงาน (SOP)',
  faq: 'ถาม-ตอบ (FAQ)',
});

export const VALID_ARTICLE_KINDS = Object.freeze(Object.keys(ARTICLE_KIND_LABELS));
export const MAX_RECENT_ITEMS = 12;
export const MAX_LATER_ITEMS = 30;
export const MAX_NOTE_LENGTH = 3000;
export const MAX_NOTE_ENTRIES = 100;
export const MAX_COMPLETED_LESSONS = 200;
export const MAX_SPACED_REVIEW_ENTRIES = 200;
export const VALID_REVIEW_STATUSES = Object.freeze(['mastered', 'needs_review']);

function sanitizeEntryList(items, limit) {
  if (!Array.isArray(items)) return [];
  const seen = new Set();
  const out = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const url = typeof item.url === 'string' ? item.url.trim() : '';
    if (!/^https?:\/\//i.test(url) || seen.has(url)) continue;
    seen.add(url);
    out.push({
      name: String(item.name || 'เอกสาร').trim().slice(0, 180) || 'เอกสาร',
      url: url.slice(0, 1500),
    });
    if (out.length >= limit) break;
  }
  return out;
}

function sanitizeNotesMap(notes) {
  const out = {};
  if (!notes || typeof notes !== 'object' || Array.isArray(notes)) return out;
  for (const [key, val] of Object.entries(notes)) {
    if (Object.keys(out).length >= MAX_NOTE_ENTRIES) break;
    if (typeof key !== 'string' || !key.trim() || key.length > 1500) continue;
    if (typeof val !== 'string') continue;
    const trimmed = val.slice(0, MAX_NOTE_LENGTH);
    if (trimmed.trim()) out[key] = trimmed;
  }
  return out;
}

/**
 * Merges local browser workspace state with cloud Firestore workspace state.
 * Preserves local items first (most recent on current device), appends unique cloud items,
 * and combines notes without dropping non-empty entries on either side.
 */
function sanitizeCompletedLessons(items) {
  if (!Array.isArray(items)) return [];
  const seen = new Set();
  const out = [];
  for (const raw of items) {
    if (typeof raw !== 'string') continue;
    const clean = raw.trim().slice(0, 120);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= MAX_COMPLETED_LESSONS) break;
  }
  return out;
}

function sanitizeSpacedReviewMap(map) {
  const out = {};
  if (!map || typeof map !== 'object' || Array.isArray(map)) return out;
  for (const [key, val] of Object.entries(map)) {
    if (Object.keys(out).length >= MAX_SPACED_REVIEW_ENTRIES) break;
    if (typeof key !== 'string' || !key.trim() || key.length > 120) continue;
    if (!VALID_REVIEW_STATUSES.includes(val)) continue;
    out[key.trim()] = val;
  }
  return out;
}

export function mergeReaderWorkspaces(localState = {}, cloudState = {}) {
  const localRecent = sanitizeEntryList(localState?.recent, MAX_RECENT_ITEMS);
  const cloudRecent = sanitizeEntryList(cloudState?.recent, MAX_RECENT_ITEMS);
  const recent = sanitizeEntryList([...localRecent, ...cloudRecent], MAX_RECENT_ITEMS);

  const localLater = sanitizeEntryList(localState?.later, MAX_LATER_ITEMS);
  const cloudLater = sanitizeEntryList(cloudState?.later, MAX_LATER_ITEMS);
  const later = sanitizeEntryList([...localLater, ...cloudLater], MAX_LATER_ITEMS);

  const cloudNotes = sanitizeNotesMap(cloudState?.notes);
  const localNotes = sanitizeNotesMap(localState?.notes);
  const notes = sanitizeNotesMap({ ...cloudNotes, ...localNotes });

  const completedLessons = sanitizeCompletedLessons([
    ...(Array.isArray(localState?.completedLessons) ? localState.completedLessons : []),
    ...(Array.isArray(cloudState?.completedLessons) ? cloudState.completedLessons : []),
  ]);

  const cloudReview = sanitizeSpacedReviewMap(cloudState?.spacedReview);
  const localReview = sanitizeSpacedReviewMap(localState?.spacedReview);
  const spacedReview = sanitizeSpacedReviewMap({ ...cloudReview, ...localReview });

  return { recent, later, notes, completedLessons, spacedReview };
}

function parseArticleTags(raw) {
  const source = Array.isArray(raw) ? raw : String(raw || '').split(/[,;]/);
  const seen = new Set();
  const tags = [];
  for (const item of source) {
    const clean = String(item || '').trim().slice(0, 40);
    if (!clean) continue;
    const key = clean.toLocaleLowerCase('th');
    if (seen.has(key)) continue;
    seen.add(key);
    tags.push(clean);
    if (tags.length >= 10) break;
  }
  return tags;
}

/**
 * Validates and normalizes a Knowledge Article payload (Case Brief / SOP / FAQ).
 */
export function validateArticlePayload(input = {}) {
  const errors = [];
  const kind = String(input.kind || 'case-brief').trim();
  const title = String(input.title || '').trim();
  const summary = String(input.summary || '').trim();
  const body = String(input.body || '').trim();
  const relatedDocUrl = String(input.relatedDocUrl || '').trim();
  const tags = parseArticleTags(input.tags);

  if (!VALID_ARTICLE_KINDS.includes(kind)) {
    errors.push('ประเภทบทความไม่ถูกต้อง');
  }
  if (!title || title.length > 180) {
    errors.push('กรุณาระบุชื่อบทความ (1–180 ตัวอักษร)');
  }
  if (!summary || summary.length > 600) {
    errors.push('กรุณาระบุบทสรุปย่อ (1–600 ตัวอักษร)');
  }
  if (!body || body.length > 12000) {
    errors.push('กรุณาระบุเนื้อหาบทความ (1–12,000 ตัวอักษร)');
  }
  if (relatedDocUrl && (!/^https:\/\//i.test(relatedDocUrl) || relatedDocUrl.length > 1500)) {
    errors.push('ลิงก์เอกสารอ้างอิงต้องขึ้นต้นด้วย https://');
  }

  return {
    ok: errors.length === 0,
    errors,
    payload: {
      kind,
      title,
      summary,
      body,
      relatedDocUrl,
      tags,
    },
  };
}

/**
 * Filters published knowledge articles by kind, multi-term Thai/English search query, and optional tag.
 */
export function filterKnowledgeArticles(articles, { kind = 'all', query = '', tag = '' } = {}) {
  if (!Array.isArray(articles)) return [];
  const terms = String(query || '')
    .trim()
    .toLocaleLowerCase('th')
    .split(/\s+/)
    .filter(Boolean);
  const tagNeedle = String(tag || '').trim().toLocaleLowerCase('th');

  return articles.filter((item) => {
    if (!item || typeof item !== 'object') return false;
    if (item.status && item.status !== 'published') return false;
    if (kind && kind !== 'all' && item.kind !== kind) return false;
    if (tagNeedle) {
      const itemTags = Array.isArray(item.tags) ? item.tags : [];
      const hasTag = itemTags.some((t) => String(t).toLocaleLowerCase('th').includes(tagNeedle));
      if (!hasTag) return false;
    }
    if (terms.length > 0) {
      const haystack = [
        item.title,
        item.summary,
        item.body,
        ARTICLE_KIND_LABELS[item.kind] || '',
        ...(Array.isArray(item.tags) ? item.tags : []),
      ]
        .join(' ')
        .toLocaleLowerCase('th');
      if (!terms.every((t) => haystack.includes(t))) return false;
    }
    return true;
  });
}
