// Phase H: In-App Article Composer & Legal Q&A Board (กระดานถาม-ตอบกฎหมาย)
// Pure, framework-free ES module for LawLand KM.

export const QA_STATUS_LABELS = Object.freeze({
  open: 'รอคำตอบ',
  answered: 'ตอบแล้ว',
  closed: 'ปิดกระทู้',
});

export const VALID_QA_STATUSES = Object.freeze(Object.keys(QA_STATUS_LABELS));

function parseQaTags(raw) {
  const src = Array.isArray(raw) ? raw : String(raw || '').split(/[,;]/);
  const seen = new Set();
  const out = [];
  for (const item of src) {
    const clean = String(item || '').trim().slice(0, 40);
    if (!clean) continue;
    const key = clean.toLocaleLowerCase('th');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 8) break;
  }
  return out;
}

/**
 * Validates a new Legal Q&A question submitted by a signed-in user.
 */
export function validateQuestionPayload(input = {}) {
  const errors = [];
  const title = String(input.title || '').trim();
  const detail = String(input.detail || '').trim();
  const category = String(input.category || '').trim().slice(0, 100);
  const tags = parseQaTags(input.tags);

  if (title.length < 5 || title.length > 180) {
    errors.push('กรุณาระบุหัวข้อคำถาม (5–180 ตัวอักษร)');
  }
  if (detail.length < 5 || detail.length > 3000) {
    errors.push('กรุณาระบุรายละเอียดคำถาม (5–3,000 ตัวอักษร)');
  }

  return {
    ok: errors.length === 0,
    errors,
    payload: {
      title,
      detail,
      category,
      tags,
      status: 'open',
      answer: '',
      answerDocUrl: '',
    },
  };
}

/**
 * Validates an official answer posted by an Admin/Expert on a Legal Q&A question.
 */
export function validateAnswerPayload(input = {}) {
  const errors = [];
  const answer = String(input.answer || '').trim();
  const answerDocUrl = String(input.answerDocUrl || '').trim();
  const status = VALID_QA_STATUSES.includes(input.status) ? input.status : 'answered';

  if (answer.length < 3 || answer.length > 6000) {
    errors.push('กรุณาระบุคำตอบ (3–6,000 ตัวอักษร)');
  }
  if (answerDocUrl && (!/^https:\/\//i.test(answerDocUrl) || answerDocUrl.length > 1500)) {
    errors.push('ลิงก์เอกสารอ้างอิงต้องขึ้นต้นด้วย https://');
  }

  return {
    ok: errors.length === 0,
    errors,
    payload: {
      answer,
      answerDocUrl,
      status,
    },
  };
}

/**
 * Filters Legal Q&A threads by status and Thai/English multi-term search query.
 */
export function filterLegalQuestions(questions = [], { status = 'all', query = '' } = {}) {
  if (!Array.isArray(questions)) return [];
  const terms = String(query || '')
    .trim()
    .toLocaleLowerCase('th')
    .split(/\s+/)
    .filter(Boolean);

  return questions.filter((q) => {
    if (!q || typeof q !== 'object') return false;
    const qStatus = q.status || 'open';
    if (status && status !== 'all' && qStatus !== status) return false;
    if (terms.length > 0) {
      const hay = [
        q.title,
        q.detail,
        q.answer,
        q.category,
        ...(Array.isArray(q.tags) ? q.tags : []),
      ]
        .join(' ')
        .toLocaleLowerCase('th');
      if (!terms.every((t) => hay.includes(t))) return false;
    }
    return true;
  });
}

/**
 * Validates a webboard-style comment posted below a KM article.
 */
export function validateArticleCommentPayload(input = {}) {
  const errors = [];
  const body = String(input.body || '').trim();
  const replyToAuthor = String(input.replyToAuthor || '').trim().slice(0, 120);
  const rawNum = Number(input.replyToNumber || 0);
  const replyToNumber = Number.isInteger(rawNum) && rawNum > 0 && rawNum <= 10000 ? rawNum : 0;

  if (body.length < 2 || body.length > 2000) {
    errors.push('กรุณาพิมพ์ความคิดเห็น (2–2,000 ตัวอักษร)');
  }

  return {
    ok: errors.length === 0,
    errors,
    payload: {
      body,
      replyToAuthor,
      replyToNumber,
    },
  };
}

/**
 * Sorts article comments chronologically (oldest first, webboard style) and assigns 1-based commentNumber.
 */
export function sortArticleComments(comments = []) {
  if (!Array.isArray(comments)) return [];
  const toMs = (ts) => {
    if (!ts) return 0;
    if (typeof ts === 'number') return ts;
    if (typeof ts?.toMillis === 'function') return ts.toMillis();
    if (typeof ts?.seconds === 'number') return ts.seconds * 1000;
    const parsed = Date.parse(String(ts));
    return Number.isNaN(parsed) ? 0 : parsed;
  };
  return [...comments]
    .filter((c) => c && typeof c === 'object')
    .sort((a, b) => toMs(a.createdAt) - toMs(b.createdAt))
    .map((c, idx) => ({ ...c, commentNumber: idx + 1 }));
}
