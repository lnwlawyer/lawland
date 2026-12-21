// Phase Q: Micro-Learning Quick Cards, Personal Case Folders & Article Highlight Clipping
// Pure, framework-free ES module for LawLand.

import { QUICK_CARDS_100 } from './km-quickcards-100.mjs';

export const DEFAULT_QUICK_CARDS = Object.freeze([
  Object.freeze({
    id: 'qc-1',
    series: 'หมวด 3 · เช่า / ได้มาโดยการครอบครอง',
    tabLabel: '00 · ครอบครองปรปักษ์ 10 ปี',
    sectionBadge: 'ป.พ.พ. ม. 1382',
    headline: 'ครอบครองปรปักษ์ต้องครบ 4 เงื่อนไข',
    points: Object.freeze([
      'ครอบครองโดยสงบ เปิดเผย และเจตนาเป็นเจ้าของ',
      'ติดต่อกันครบ 10 ปี เฉพาะที่ดินมีโฉนด (น.ส. 4)',
    ]),
    noteBox: 'มาตรา 1382',
    source: 'ที่มา: ประมวลกฎหมายแพ่งและพาณิชย์ มาตรา 1382',
  }),
  Object.freeze({
    id: 'qc-2',
    series: 'หมวด 1 · มรดก',
    tabLabel: '00 · ผู้จัดการมรดกตามคำสั่งศาล',
    sectionBadge: 'ป.ที่ดิน ม. 82',
    headline: 'มีคำสั่งศาลแล้ว โอนได้ไม่ต้องประกาศ 30 วัน',
    points: Object.freeze([
      'ตรวจคำสั่งศาลแต่งตั้งผู้จัดการมรดกและหนังสือรับรองคดีถึงที่สุด',
      'จดทะเบียนลงชื่อผู้จัดการมรดกและโอนให้ทายาทตามสิทธิ',
    ]),
    noteBox: 'มาตรา 82',
    source: 'ที่มา: ประมวลกฎหมายที่ดิน มาตรา 82',
  }),
  Object.freeze({
    id: 'qc-3',
    series: 'หมวด 4 · การอายัด',
    tabLabel: '00 · ระยะเวลาอายัดที่ดิน 30 วัน',
    sectionBadge: 'ป.ที่ดิน ม. 83',
    headline: 'การขออายัดที่ดินมีผลคุ้มครองชั่วคราว 30 วัน',
    points: Object.freeze([
      'ผู้มีส่วนได้เสียยื่นคำขอพร้อมพยานหลักฐานต่อพนักงานเจ้าหน้าที่',
      'ครบ 30 วันแล้วยังไม่มีคำสั่งศาล สิ้นสุดการอายัดโดยอัตโนมัติ',
    ]),
    noteBox: 'มาตรา 83',
    source: 'ที่มา: ประมวลกฎหมายที่ดิน มาตรา 83',
  }),
  ...QUICK_CARDS_100,
]);

/**
 * Steps through Quick Cards cyclically.
 */
export function stepQuickCardIndex(current, delta, total) {
  if (!Number.isInteger(total) || total <= 0) return 0;
  const cur = Number.isInteger(current) ? current : 0;
  const d = Number.isInteger(delta) ? delta : 0;
  return ((cur + d) % total + total) % total;
}

/**
 * Creates a new personal case folder with sanitized name.
 */
export function createCaseFolder(folders = [], name = '') {
  const cleanName = String(name || '').trim().slice(0, 100);
  const list = Array.isArray(folders) ? folders.slice() : [];
  if (!cleanName) return { ok: false, error: 'กรุณาระบุชื่อแฟ้มเคส', folders: list };
  if (list.some((f) => String(f?.name || '').toLocaleLowerCase('th') === cleanName.toLocaleLowerCase('th'))) {
    return { ok: false, error: 'มีชื่อแฟ้มเคสนี้อยู่แล้ว', folders: list };
  }
  const folder = {
    id: 'cf-' + Date.now() + '-' + (list.length + 1),
    name: cleanName,
    items: [],
    note: '',
  };
  list.unshift(folder);
  return { ok: true, folder, folders: list };
}

/**
 * Adds a document or article reference to a case folder without duplicates.
 */
export function addItemToCaseFolder(folders = [], folderId = '', item = {}) {
  if (!Array.isArray(folders) || !folderId || !item?.id || !item?.title) return folders;
  return folders.map((f) => {
    if (!f || f.id !== folderId) return f;
    const items = Array.isArray(f.items) ? f.items.slice() : [];
    if (items.some((x) => x.id === item.id && x.kind === (item.kind || 'doc'))) return f;
    items.push({
      id: String(item.id),
      kind: item.kind === 'article' ? 'article' : 'doc',
      title: String(item.title).trim().slice(0, 180),
    });
    return { ...f, items };
  });
}

/**
 * Exports a case folder into a clean Markdown summary ready to copy or print.
 */
export function exportCaseFolderSummary(folder) {
  if (!folder || typeof folder !== 'object') return '';
  const lines = [`# แฟ้มเคสงาน: ${String(folder.name || 'ไม่มีชื่อ')}`, ''];
  const items = Array.isArray(folder.items) ? folder.items : [];
  lines.push(`## เอกสารและบทความที่รวบรวม (${items.length})`);
  if (!items.length) {
    lines.push('- ยังไม่มีรายการในแฟ้ม');
  } else {
    items.forEach((it, idx) => {
      lines.push(`${idx + 1}. [${it.kind === 'article' ? 'บทความ' : 'เอกสาร'}] ${it.title}`);
    });
  }
  if (String(folder.note || '').trim()) {
    lines.push('', '## บันทึกสรุปเคส', String(folder.note).trim());
  }
  return lines.join('\n').trim() + '\n';
}

/**
 * Saves a clipped legal highlight quote into the user's personal highlights list (deduplicated).
 */
export function saveHighlightClip(highlights = [], { articleId = '', articleTitle = '', quote = '' } = {}) {
  const cleanQuote = String(quote || '').trim().slice(0, 600);
  const list = Array.isArray(highlights) ? highlights.slice() : [];
  if (!cleanQuote) return { ok: false, highlights: list };
  if (list.some((h) => h.quote === cleanQuote && h.articleId === String(articleId || ''))) {
    return { ok: true, duplicate: true, highlights: list };
  }
  const clip = {
    id: 'hl-' + Date.now() + '-' + (list.length + 1),
    articleId: String(articleId || '').slice(0, 80),
    articleTitle: String(articleTitle || 'บทความกฎหมาย').trim().slice(0, 160),
    quote: cleanQuote,
    savedAt: new Date().toISOString().slice(0, 10),
  };
  list.unshift(clip);
  return { ok: true, clip, highlights: list.slice(0, 80) };
}

/**
 * Removes a highlight clip by id.
 */
export function removeHighlightClip(highlights = [], clipId = '') {
  if (!Array.isArray(highlights)) return [];
  return highlights.filter((h) => h && h.id !== clipId);
}
