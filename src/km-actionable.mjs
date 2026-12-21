// Phase N: Actionable KM — Curated Collections, Interactive Field Checklists & Article Helpful Feedback
// Pure, framework-free ES module for LawLand.

export const DEFAULT_CURATED_COLLECTIONS = Object.freeze([
  Object.freeze({
    id: 'col-inheritance',
    title: 'ชุดโอนมรดกครบจบ',
    badge: '3 ขั้นตอน',
    steps: Object.freeze([
      { kind: 'doc', label: '1. แนวทางจดทะเบียนโอนมรดกที่ดิน' },
      { kind: 'article', label: '2. SOP รับคำขอโอนมรดก (ผู้จัดการมรดก)' },
      { kind: 'doc', label: '3. ประมวลกฎหมายที่ดิน ม. 71–78' },
    ]),
  }),
  Object.freeze({
    id: 'col-mortgage',
    title: 'ชุดจำนอง & ค่าธรรมเนียม',
    badge: '2 ขั้นตอน',
    steps: Object.freeze([
      { kind: 'doc', label: '1. คู่มือจำนองและไถ่ถอน e-Lands' },
      { kind: 'article', label: '2. FAQ เอกสารและค่าธรรมเนียมจำนอง' },
    ]),
  }),
]);

export const DEFAULT_FIELD_CHECKLISTS = Object.freeze([
  Object.freeze({
    id: 'chk-inheritance',
    title: 'เช็กลิสต์รับคำขอโอนมรดก',
    items: Object.freeze([
      'โฉนดที่ดินฉบับจริง (น.ส. 4)',
      'ใบมรณบัตรของเจ้ามรดก',
      'บัตรประชาชนและทะเบียนบ้านผู้ขอรับมรดก',
      'คำสั่งศาลแต่งตั้งผู้จัดการมรดก (ถ้ามี)',
      'พินัยกรรม / บัญชีเครือญาติครบถ้วน',
    ]),
  }),
  Object.freeze({
    id: 'chk-mortgage',
    title: 'เช็กลิสต์จดทะเบียนจำนอง',
    items: Object.freeze([
      'โฉนดที่ดินฉบับจริง',
      'บัตรประชาชนและทะเบียนบ้านผู้จำนอง / ผู้รับจำนอง',
      'หนังสือยินยอมคู่สมรส (กรณีสินสมรส)',
      'สัญญาจำนองและยอดวงเงินจำนองชัดเจน',
    ]),
  }),
]);

/**
 * Computes completion progress for a field checklist.
 */
export function computeChecklistProgress(items = [], checkedIndexes = []) {
  const total = Array.isArray(items) ? items.length : 0;
  if (!total) return { total: 0, checked: 0, percent: 0, isComplete: false };
  const validSet = new Set();
  for (const idx of Array.isArray(checkedIndexes) ? checkedIndexes : [...(checkedIndexes || [])]) {
    if (Number.isInteger(idx) && idx >= 0 && idx < total) validSet.add(idx);
  }
  const checked = validSet.size;
  const percent = Math.round((checked / total) * 100);
  return { total, checked, percent, isComplete: checked === total };
}

/**
 * Records a 'helpful' or 'needs_more' vote for an article and returns normalized counts.
 */
export function recordArticleFeedback(feedbackMap = {}, articleId = '', vote = 'helpful') {
  const cleanId = String(articleId || '').trim();
  const base = feedbackMap && typeof feedbackMap === 'object' ? { ...feedbackMap } : {};
  if (!cleanId) return { map: base, stats: { helpful: 0, needsMore: 0, helpfulRate: 0 } };

  const cur = base[cleanId] && typeof base[cleanId] === 'object'
    ? { helpful: Number(base[cleanId].helpful) || 0, needsMore: Number(base[cleanId].needsMore) || 0 }
    : { helpful: 0, needsMore: 0 };

  if (vote === 'needs_more') {
    cur.needsMore += 1;
  } else {
    cur.helpful += 1;
  }
  base[cleanId] = cur;

  const total = cur.helpful + cur.needsMore;
  const helpfulRate = total > 0 ? Math.round((cur.helpful / total) * 100) : 0;
  return { map: base, stats: { ...cur, helpfulRate } };
}

/**
 * Summarizes articles flagged as needing more detail, ranked highest gap first.
 */
export function summarizeKnowledgeGaps(articles = [], feedbackMap = {}) {
  if (!Array.isArray(articles) || !feedbackMap || typeof feedbackMap !== 'object') return [];
  const gaps = [];
  for (const art of articles) {
    if (!art?.id) continue;
    const entry = feedbackMap[art.id];
    const needsMore = Number(entry?.needsMore) || 0;
    const helpful = Number(entry?.helpful) || 0;
    if (needsMore > 0) {
      gaps.push({
        id: art.id,
        title: String(art.title || 'ไม่มีหัวข้อ'),
        needsMore,
        helpful,
      });
    }
  }
  return gaps.sort((a, b) => b.needsMore - a.needsMore || a.helpful - b.helpful);
}
