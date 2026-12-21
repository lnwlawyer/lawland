// Phase E: System & UX/UI Navigation Helpers (Breadcrumbs, Command Palette, Mobile Bottom Nav)
// Pure, framework-free ES module for LawLand.

export const SPECIAL_VIEW_TITLES = Object.freeze({
  home: 'หน้าหลัก',
  'global-search': 'ค้นหาทั้งหมด',
  'reader-recent': 'อ่านล่าสุด',
  'reader-later': 'อ่านภายหลัง',
  'km-articles': 'คลังความรู้',
  'km-assistant': 'ค้นหาอัจฉริยะ',
  'km-qa': 'ถาม-ตอบ',
  settings: 'การตั้งค่า',
  about: 'เกี่ยวกับ',
  'admin-management': 'จัดการระบบ',
});

export const KM_COMMAND_SHORTCUTS = Object.freeze([
  { id: 'home', title: 'หน้าหลัก', group: 'หลัก' },
  { id: 'global-search', title: 'ค้นหาเอกสารทั้งหมด', group: 'ค้นหา' },
  { id: 'km-articles', title: 'คลังความรู้', keywords: 'บทความ ฎีกา SOP FAQ', group: 'KM' },
  { id: 'km-assistant', title: 'ค้นหาอัจฉริยะ', group: 'KM' },
  { id: 'km-qa', title: 'ถาม-ตอบกฎหมาย', group: 'KM' },
  { id: 'reader-later', title: 'อ่านภายหลัง', group: 'ส่วนตัว' },
  { id: 'reader-recent', title: 'อ่านล่าสุด', group: 'ส่วนตัว' },
  { id: 'settings', title: 'ตั้งค่า', group: 'ระบบ' },
]);

/**
 * Builds an ordered, deduplicated breadcrumb list from historyStack.
 */
export function buildBreadcrumbs(historyStack = [], { mainMenuData = [], subMenuData = {} } = {}) {
  if (!Array.isArray(historyStack) || historyStack.length === 0) return [];
  const mainMap = new Map();
  for (const m of Array.isArray(mainMenuData) ? mainMenuData : []) {
    if (m && typeof m.menuId === 'string') mainMap.set(m.menuId, m.menuTitle || m.menuId);
  }
  const subMap = new Map();
  if (subMenuData && typeof subMenuData === 'object') {
    for (const items of Object.values(subMenuData)) {
      if (!Array.isArray(items)) continue;
      for (const sm of items) {
        if (sm && typeof sm.subMenuId === 'string') subMap.set(sm.subMenuId, sm.subMenuTitle || sm.subMenuId);
      }
    }
  }

  const crumbs = [];
  historyStack.forEach((id, idx) => {
    if (typeof id !== 'string' || !id) return;
    const label = SPECIAL_VIEW_TITLES[id] || mainMap.get(id) || subMap.get(id) || id;
    crumbs.push({ id, label, index: idx, isCurrent: idx === historyStack.length - 1 });
  });
  return crumbs;
}

/**
 * Searches across KM shortcuts, main menus, and submenus for the Command Palette (Ctrl+K).
 */
export function searchCommandItems(query = '', { mainMenus = [], subMenus = {}, kmShortcuts = KM_COMMAND_SHORTCUTS } = {}) {
  const terms = String(query || '')
    .trim()
    .toLocaleLowerCase('th')
    .split(/\s+/)
    .filter(Boolean);

  const items = [];
  const seen = new Set();
  const pushUnique = (entry) => {
    if (!entry?.id || seen.has(entry.id)) return;
    seen.add(entry.id);
    items.push(entry);
  };

  for (const sc of Array.isArray(kmShortcuts) ? kmShortcuts : []) {
    pushUnique(sc);
  }
  for (const m of Array.isArray(mainMenus) ? mainMenus : []) {
    if (!m || typeof m.menuId !== 'string') continue;
    pushUnique({ id: m.menuId, title: String(m.menuTitle || m.menuId), group: 'หมวดหมู่หลัก' });
  }
  if (subMenus && typeof subMenus === 'object') {
    for (const list of Object.values(subMenus)) {
      if (!Array.isArray(list)) continue;
      for (const sm of list) {
        if (!sm || typeof sm.subMenuId !== 'string') continue;
        pushUnique({ id: sm.subMenuId, title: String(sm.subMenuTitle || sm.subMenuId), group: 'หมวดหมู่ย่อย' });
      }
    }
  }

  if (!terms.length) return items.slice(0, 14);
  return items
    .filter((item) => {
      const hay = (item.title + ' ' + (item.keywords || '') + ' ' + item.group + ' ' + item.id).toLocaleLowerCase('th');
      return terms.every((t) => hay.includes(t));
    })
    .slice(0, 20);
}

/**
 * Resolves which mobile bottom-bar tab should be highlighted for any contentId.
 */
export function resolveMobileNavTab(contentId) {
  if (contentId === 'global-search') return 'global-search';
  if (contentId === 'km-qa') return 'km-qa';
  if (contentId === 'km-articles' || contentId === 'km-quickcards' || contentId === 'km-learning' || contentId === 'km-assistant') return 'km-articles';
  if (contentId === 'reader-recent' || contentId === 'reader-later') return 'reader-later';
  return 'home';
}
