// Phase P: World-Class Legal KM Suite
// 1. Law Amendment Timeline  2. Verified Owner Sticker  3. Cited-By Backlinks
// 4. Quick Land-Law Glossary 5. GOV.UK-Style Step-by-Step Decision Helper
// Pure, framework-free ES module for LawLand.

export const DEFAULT_LAND_GLOSSARY = Object.freeze([
  Object.freeze({ term: 'น.ส. 4 (โฉนดที่ดิน)', aliases: ['น.ส.4', 'นส4', 'โฉนด'], desc: 'หนังสือแสดงกรรมสิทธิ์ที่ดินเต็มรูปแบบ สามารถซื้อขาย โอน จำนองได้ทันที' }),
  Object.freeze({ term: 'น.ส. 3 ก.', aliases: ['นส3ก', 'น.ส.3ก'], desc: 'หนังสือรับรองการทำประโยชน์ที่มีระวางรูปถ่ายทางอากาศ จดทะเบียนโอนได้โดยไม่ต้องรอประกาศ 30 วัน' }),
  Object.freeze({ term: 'ส.ค. 1', aliases: ['สค1', 'ส.ค.1'], desc: 'แบบแจ้งการครอบครองที่ดิน เป็นหลักฐานแสดงสิทธิครอบครองเดิม ใช้ยื่นขอออกโฉนดตามหลักเกณฑ์กฎหมาย' }),
  Object.freeze({ term: 'ป.ที่ดิน', aliases: ['ประมวลกฎหมายที่ดิน'], desc: 'ประมวลกฎหมายที่ดิน พ.ศ. 2497 กฎหมายแม่บทว่าด้วยสิทธิและการจดทะเบียนที่ดิน' }),
  Object.freeze({ term: 'ทรัพย์อิงสิทธิ', aliases: ['พ.ร.บ. ทรัพย์อิงสิทธิ'], desc: 'สิทธิการใช้ประโยชน์ในอสังหาริมทรัพย์ระยะยาวสูงสุด 30 ปี สามารถโอนและใช้เป็นหลักประกันจำนองได้' }),
  Object.freeze({ term: 'ครอบครองปรปักษ์', aliases: ['ปรปักษ์', 'ม.1382'], desc: 'การได้กรรมสิทธิ์ในที่ดินมีโฉนดของผู้อื่นโดยครอบครองสงบ เปิดเผย เจตนาเป็นเจ้าของติดต่อกัน 10 ปี (ป.พ.พ. ม. 1382)' }),
  Object.freeze({ term: 'อายัดที่ดิน', aliases: ['ม.83'], desc: 'การขอระงับการจดทะเบียนชั่วคราวตาม ป.ที่ดิน ม. 83 มีกำหนด 30 วัน เพื่อคุ้มครองสิทธิระหว่างฟ้องคดี' }),
  Object.freeze({ term: 'ภาระจำยอม', aliases: ['ทางจำเป็น'], desc: 'ทรัพยสิทธิที่ทำให้เจ้าของที่ดินแปลงหนึ่งต้องยอมรับกรรมบางอย่างเพื่อประโยชน์แก่ที่ดินอีกแปลงหนึ่ง' }),
]);

export const DEFAULT_DECISION_TREES = Object.freeze([
  Object.freeze({
    id: 'dt-sbt',
    title: 'เช็กภาษีธุรกิจเฉพาะ (3.3%)',
    questions: Object.freeze([
      { id: 'q1', text: 'ผู้ขายถือครองที่ดินครบ 5 ปีขึ้นไปหรือไม่?' },
      { id: 'q2', text: 'มีชื่ออยู่ในทะเบียนบ้านหลังนี้ครบ 1 ปีขึ้นไปหรือไม่?' },
    ]),
    outcomes: Object.freeze({
      yes_any: { verdict: 'ได้รับยกเว้นภาษีธุรกิจเฉพาะ', detail: 'ชำระเฉพาะอากรแสตมป์ 0.5% และค่าธรรมเนียมโอนตามเกณฑ์', refLabel: 'เปิดแนวทางคำนวณภาษี' },
      no_both: { verdict: 'เข้าข่ายเสียภาษีธุรกิจเฉพาะ 3.3%', detail: 'คิดจากราคาประเมินหรือราคาซื้อขายแล้วแต่อย่างใดสูงกว่า (ไม่ต้องเสียอากรแสตมป์ซ้ำ)', refLabel: 'เปิดแนวทางคำนวณภาษี' },
    }),
  }),
  Object.freeze({
    id: 'dt-inherit',
    title: 'เช็กการประกาศโอนมรดก 30 วัน',
    questions: Object.freeze([
      { id: 'q1', text: 'มีคำสั่งศาลแต่งตั้งผู้จัดการมรดกแล้วหรือไม่?' },
      { id: 'q2', text: 'เป็นการโอนให้ทายาทตามคำสั่งศาล/พินัยกรรมครบถ้วนหรือไม่?' },
    ]),
    outcomes: Object.freeze({
      yes_both: { verdict: 'จดทะเบียนโอนมรดกตามคำสั่งศาลได้ทันที', detail: 'ดำเนินการจดทะเบียนลงชื่อผู้จัดการมรดกและโอนให้ทายาทตามขั้นตอน SOP', refLabel: 'เปิด SOP โอนมรดก' },
      need_notice: { verdict: 'ต้องปิดประกาศรับมรดก 30 วัน', detail: 'กรณีไม่มีผู้จัดการมรดก ต้องสอบสวนทายาทและปิดประกาศ 30 วันก่อนจดทะเบียน', refLabel: 'เปิด SOP โอนมรดก' },
    }),
  }),
]);

/**
 * Normalizes a document's amendment timeline into ordered chronological steps.
 */
export function buildAmendmentTimeline(doc = {}) {
  if (!doc || typeof doc !== 'object') return [];
  const raw = Array.isArray(doc.amendments) ? doc.amendments : [];
  if (!raw.length) return [];
  return raw
    .filter((s) => s && (s.year || s.label))
    .map((s) => ({
      year: String(s.year || '').trim().slice(0, 16),
      label: String(s.label || '').trim().slice(0, 160),
      status: ['origin', 'amended', 'current', 'repealed'].includes(s.status) ? s.status : 'amended',
    }));
}

/**
 * Formats a Guru/Slab-style Verified Owner badge for documents or articles.
 */
export function formatVerificationBadge(item = {}, referenceDateIso = new Date().toISOString().slice(0, 10)) {
  if (!item || typeof item !== 'object' || !item.verifiedBy) {
    return { text: '', state: 'unverified' };
  }
  const owner = String(item.verifiedBy).trim().slice(0, 60);
  const verifiedAt = String(item.verifiedAt || '').trim().slice(0, 20);
  const refMs = Date.parse(String(referenceDateIso || '').slice(0, 10));
  const dueMs = item.reviewDueDate ? Date.parse(String(item.reviewDueDate).slice(0, 10)) : NaN;
  const expiring = Number.isFinite(refMs) && Number.isFinite(dueMs) && dueMs < refMs;

  const text = expiring
    ? `⚠️ ควรตรวจซ้ำ · ${owner}`
    : `✓ ตรวจแล้ว · ${owner}${verifiedAt ? ' (' + verifiedAt + ')' : ''}`;
  return { text, state: expiring ? 'expiring' : 'verified' };
}

/**
 * Finds all published articles and Q&A threads that cite a given document (Cited-By Backlinks).
 */
export function findCitedByReferences(doc = {}, { articles = [], questions = [] } = {}) {
  if (!doc || typeof doc !== 'object' || (!doc.id && !doc.url)) return [];
  const docId = String(doc.id || '').trim();
  const docUrl = String(doc.url || '').trim();
  const refs = [];

  for (const art of Array.isArray(articles) ? articles : []) {
    if (!art || art.status === 'draft' || art.status === 'trashed') continue;
    const matchId = docId && art.relatedDocId === docId;
    const matchUrl = docUrl && art.relatedDocUrl === docUrl;
    if (matchId || matchUrl) {
      refs.push({ kind: 'article', id: String(art.id || ''), title: String(art.title || 'บทความ') });
    }
  }
  for (const q of Array.isArray(questions) ? questions : []) {
    if (!q) continue;
    const matchId = docId && q.answerDocId === docId;
    const matchUrl = docUrl && q.answerDocUrl === docUrl;
    if (matchId || matchUrl) {
      refs.push({ kind: 'qa', id: String(q.id || ''), title: String(q.title || 'กระทู้ถาม-ตอบ') });
    }
  }
  return refs;
}

/**
 * Searches the Thai land-law glossary by term, alias, or description.
 */
export function searchGlossary(query = '', glossary = DEFAULT_LAND_GLOSSARY) {
  const clean = String(query || '').trim().toLocaleLowerCase('th');
  const list = Array.isArray(glossary) ? glossary : [];
  if (!clean) return list.slice(0, 6);
  const terms = clean.split(/\s+/).filter(Boolean);
  return list.filter((entry) => {
    const hay = [entry.term, ...(entry.aliases || []), entry.desc].join(' ').toLocaleLowerCase('th');
    return terms.every((t) => hay.includes(t));
  });
}

/**
 * Evaluates a step-by-step GOV.UK-style decision tree given boolean answers { q1, q2 }.
 */
export function evaluateDecisionStep(tree, answers = {}) {
  if (!tree || !tree.outcomes) return null;
  const q1 = answers.q1;
  const q2 = answers.q2;
  if (typeof q1 !== 'boolean') return { step: 0, done: false, question: tree.questions[0] };
  if (tree.id === 'dt-sbt') {
    if (q1 === true) return { step: 2, done: true, outcome: tree.outcomes.yes_any };
    if (typeof q2 !== 'boolean') return { step: 1, done: false, question: tree.questions[1] };
    return { step: 2, done: true, outcome: q2 ? tree.outcomes.yes_any : tree.outcomes.no_both };
  }
  if (tree.id === 'dt-inherit') {
    if (q1 === false) return { step: 2, done: true, outcome: tree.outcomes.need_notice };
    if (typeof q2 !== 'boolean') return { step: 1, done: false, question: tree.questions[1] };
    return { step: 2, done: true, outcome: q2 ? tree.outcomes.yes_both : tree.outcomes.need_notice };
  }
  return null;
}
