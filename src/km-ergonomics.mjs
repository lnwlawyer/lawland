// Phase G: KM UX Ergonomics — Popular Tag Chips, Notes Markdown/JSON Export & Keyboard List Navigation
// Pure, framework-free ES module for LawLand.

/**
 * Extracts top clickable tag chips from published documents.
 */
export function buildTopTagChips(documents = [], maxChips = 8) {
  if (!Array.isArray(documents)) return [];
  const counts = new Map();
  for (const doc of documents) {
    if (!doc || typeof doc !== 'object') continue;
    if (doc.status && doc.status !== 'published') continue;
    if (!Array.isArray(doc.tags)) continue;
    for (const raw of doc.tags) {
      const clean = String(raw || '').trim();
      if (!clean) continue;
      const key = clean.toLocaleLowerCase('th');
      const cur = counts.get(key) || { tag: clean, count: 0 };
      cur.count++;
      counts.set(key, cur);
    }
  }
  return [...counts.values()]
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, 'th'))
    .slice(0, maxChips);
}

/**
 * Formats the user's personal reading workspace (later, recent, notes) into a clean Markdown document.
 */
export function exportReaderWorkspaceMarkdown(state = {}) {
  const later = Array.isArray(state.later) ? state.later : [];
  const recent = Array.isArray(state.recent) ? state.recent : [];
  const notes = state.notes && typeof state.notes === 'object' && !Array.isArray(state.notes) ? state.notes : {};

  const lines = ['# บันทึกและคลังอ่านส่วนตัว — LawLand KM', ''];

  lines.push('## รายการอ่านภายหลัง (' + later.length + ')');
  if (!later.length) {
    lines.push('- ยังไม่มีรายการ');
  } else {
    for (const item of later) {
      if (!item?.url) continue;
      lines.push(`- [${String(item.name || 'เอกสาร')}](${String(item.url)})`);
      if (notes[item.url]) {
        lines.push(`  - บันทึก: ${String(notes[item.url]).replace(/\r?\n/g, ' ')}`);
      }
    }
  }
  lines.push('');

  const noteEntries = Object.entries(notes).filter(([k, v]) => typeof k === 'string' && typeof v === 'string' && v.trim());
  lines.push('## บันทึกส่วนตัวทั้งหมด (' + noteEntries.length + ')');
  if (!noteEntries.length) {
    lines.push('- ยังไม่มีบันทึกส่วนตัว');
  } else {
    for (const [url, noteText] of noteEntries) {
      const matched = [...later, ...recent].find((x) => x?.url === url);
      const heading = matched?.name ? `${matched.name} (${url})` : url;
      lines.push(`### ${heading}`);
      lines.push(noteText.trim());
      lines.push('');
    }
  }

  return lines.join('\n').trim() + '\n';
}

/**
 * Serializes personal workspace into a versioned JSON backup string.
 */
export function exportReaderWorkspaceJson(state = {}) {
  return JSON.stringify(
    {
      format: 'lawland-workspace-backup-v1',
      recent: Array.isArray(state.recent) ? state.recent.slice(0, 12) : [],
      later: Array.isArray(state.later) ? state.later.slice(0, 30) : [],
      notes: state.notes && typeof state.notes === 'object' && !Array.isArray(state.notes) ? state.notes : {},
    },
    null,
    2
  );
}

/**
 * Safely validates and parses an imported JSON workspace backup.
 */
export function parseImportedWorkspaceJson(rawText) {
  try {
    const parsed = JSON.parse(String(rawText || ''));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'รูปแบบไฟล์สำรองไม่ถูกต้อง' };
    }
    const cleanList = (arr, limit) => {
      if (!Array.isArray(arr)) return [];
      const seen = new Set();
      const out = [];
      for (const item of arr) {
        const url = typeof item?.url === 'string' ? item.url.trim() : '';
        if (!/^https?:\/\//i.test(url) || seen.has(url)) continue;
        seen.add(url);
        out.push({ name: String(item.name || 'เอกสาร').trim().slice(0, 180) || 'เอกสาร', url: url.slice(0, 1500) });
        if (out.length >= limit) break;
      }
      return out;
    };
    const notes = {};
    if (parsed.notes && typeof parsed.notes === 'object' && !Array.isArray(parsed.notes)) {
      for (const [k, v] of Object.entries(parsed.notes)) {
        if (Object.keys(notes).length >= 100) break;
        if (typeof k !== 'string' || !k.trim() || k.length > 1500 || typeof v !== 'string') continue;
        if (v.trim()) notes[k] = v.slice(0, 3000);
      }
    }
    return {
      ok: true,
      state: {
        recent: cleanList(parsed.recent, 12),
        later: cleanList(parsed.later, 30),
        notes,
      },
    };
  } catch {
    return { ok: false, error: 'ไม่สามารถอ่านไฟล์ JSON ได้' };
  }
}

/**
 * Computes next active index for ArrowDown / ArrowUp / Home / End keyboard list navigation.
 */
export function nextListFocusIndex(currentIndex, key, total) {
  if (!Number.isInteger(total) || total <= 0) return -1;
  if (key === 'Home') return 0;
  if (key === 'End') return total - 1;
  if (key === 'ArrowDown') return currentIndex < 0 ? 0 : (currentIndex + 1) % total;
  if (key === 'ArrowUp') return currentIndex <= 0 ? total - 1 : currentIndex - 1;
  return currentIndex;
}

/**
 * Triggers a client-side download of a UTF-8 text file cleanly.
 */
export function downloadTextFile(filename, content, mimeType = 'text/plain;charset=utf-8') {
  const payload = new Blob([String(content ?? '')], { type: mimeType });
  const objectUrl = URL.createObjectURL(payload);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}
