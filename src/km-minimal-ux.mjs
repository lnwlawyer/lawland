// Phase K: Minimalist UX & Accessibility Helpers (Unified Quick Search, Auto TOC, Clean Citation, Reading Themes)
// Pure, framework-free ES module for LawLand.

/**
 * Normalizes a reading theme name to one of 'light', 'sepia', or 'dark'.
 */
export function normalizeReadingTheme(mode) {
  const clean = String(mode || '').trim().toLowerCase();
  if (clean === 'dark' || clean === 'sepia' || clean === 'light') return clean;
  return 'light';
}

/**
 * Extracts H2 (## ) headings from markdown article text to build a compact jump-to-section TOC.
 */
export function extractArticleHeadings(rawText = '') {
  const lines = String(rawText || '').replace(/\r\n/g, '\n').split('\n');
  const headings = [];
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (/^##\s+/.test(trimmed)) {
      const title = trimmed.replace(/^##\s+/, '').trim();
      if (title) {
        headings.push({
          id: `sec-${headings.length + 1}`,
          title,
        });
      }
    }
  }
  return headings;
}

/**
 * Formats a clean, minimalist Thai citation string ready to paste into memos or chat.
 */
export function buildCleanCitation({ title = '', category = '', legalRef = '', url = '' } = {}) {
  const cleanTitle = String(title || '').trim();
  if (!cleanTitle) return '';
  const parts = [cleanTitle];
  const cleanRef = String(legalRef || '').trim();
  if (cleanRef) parts.push(`(${cleanRef})`);
  const cleanCat = String(category || '').trim();
  if (cleanCat) parts.push(`— ${cleanCat}`);
  const cleanUrl = String(url || '').trim();
  if (cleanUrl) parts.push(cleanUrl);
  return parts.join(' ');
}

/**
 * Searches across navigation shortcuts, menus, articles, and Q&A threads for the minimalist Quick Search modal.
 */
export function searchUnifiedQuickItems(
  query = '',
  { shortcuts = [], menus = [], articles = [], questions = [] } = {}
) {
  const terms = String(query || '')
    .trim()
    .toLocaleLowerCase('th')
    .split(/\s+/)
    .filter(Boolean);

  const items = [];
  const seen = new Set();
  const push = (entry) => {
    if (!entry?.id || !entry?.title) return;
    const key = `${entry.kind}:${entry.id}`;
    if (seen.has(key)) return;
    seen.add(key);
    items.push(entry);
  };

  for (const sc of Array.isArray(shortcuts) ? shortcuts : []) {
    push({ kind: 'menu', id: sc.id, title: String(sc.title || sc.id), badge: sc.group || 'เมนู' });
  }
  for (const m of Array.isArray(menus) ? menus : []) {
    const id = m?.menuId || m?.id;
    const title = m?.menuTitle || m?.title;
    if (id && title) push({ kind: 'menu', id: String(id), title: String(title), badge: 'หมวดเอกสาร' });
  }
  for (const art of Array.isArray(articles) ? articles : []) {
    if (!art?.id || !art?.title) continue;
    push({
      kind: 'article',
      id: String(art.id),
      title: String(art.title),
      badge: art.type || 'บทความ',
      extra: String(art.summary || art.body || '').slice(0, 120),
    });
  }
  for (const q of Array.isArray(questions) ? questions : []) {
    if (!q?.id || !q?.title) continue;
    push({
      kind: 'qa',
      id: String(q.id),
      title: String(q.title),
      badge: 'ถาม-ตอบ',
      extra: String(q.body || q.category || '').slice(0, 120),
    });
  }

  if (!terms.length) return items.slice(0, 12);
  return items
    .filter((item) => {
      const hay = `${item.title} ${item.badge} ${item.extra || ''}`.toLocaleLowerCase('th');
      return terms.every((t) => hay.includes(t));
    })
    .slice(0, 18);
}
