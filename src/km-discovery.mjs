// Pure KM discovery, legal-status filtering, recent updates, and link health audit helpers.

export const LEGAL_STATUS_BADGES = Object.freeze({
  active: 'บังคับใช้อยู่',
  amended: 'แก้ไขเพิ่มเติม',
  repealed: 'ยกเลิกแล้ว',
});

export function buildKmExtraText(item = {}) {
  const parts = [];
  if (item.docNumber) parts.push(String(item.docNumber));
  if (item.buddhistYear) parts.push(String(item.buddhistYear));
  if (Array.isArray(item.tags) && item.tags.length) parts.push(item.tags.join(' '));
  return parts.join(' ');
}

export function matchesKmFilters(item = {}, filters = {}) {
  const effectiveStatus = item.legalStatus || 'active';
  const wantedStatus = filters.legalStatus || 'all';
  if (filters.hideRepealed && effectiveStatus === 'repealed') return false;
  if (wantedStatus !== 'all' && effectiveStatus !== wantedStatus) return false;

  const wantedYear = String(filters.year || '').trim();
  if (wantedYear && String(item.buddhistYear || '') !== wantedYear) return false;

  const wantedTag = String(filters.tag || '').trim().toLocaleLowerCase('th');
  if (wantedTag) {
    const tags = Array.isArray(item.tags) ? item.tags : [];
    const hit = tags.some((t) => String(t || '').toLocaleLowerCase('th').includes(wantedTag));
    if (!hit) return false;
  }

  return true;
}

function timestampMillis(ts) {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts.toMillis === 'function') return ts.toMillis();
  if (typeof ts.seconds === 'number') return ts.seconds * 1000;
  const parsed = Date.parse(String(ts));
  return Number.isFinite(parsed) ? parsed : 0;
}

export function selectRecentUpdates(documents, limitCount = 6) {
  const published = (Array.isArray(documents) ? documents : []).filter(
    (d) => d && d.status === 'published' && typeof d.url === 'string' && /^https:\/\//i.test(d.url)
  );
  return [...published]
    .sort((a, b) => {
      const timeDiff = timestampMillis(b.updatedAt) - timestampMillis(a.updatedAt);
      if (timeDiff !== 0) return timeDiff;
      return Number(b.buddhistYear || 0) - Number(a.buddhistYear || 0);
    })
    .slice(0, Math.max(1, limitCount));
}

export function collectPopularTags(documents, limitCount = 12) {
  const counts = new Map();
  for (const doc of Array.isArray(documents) ? documents : []) {
    if (!doc || doc.status === 'trashed' || !Array.isArray(doc.tags)) continue;
    for (const raw of doc.tags) {
      const tag = String(raw || '').trim();
      if (!tag) continue;
      counts.set(tag, (counts.get(tag) || 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'th'))
    .slice(0, Math.max(1, limitCount))
    .map(([tag, count]) => ({ tag, count }));
}

export function auditDocumentLinks(documents) {
  const findings = [];
  const seenUrls = new Map();

  for (const doc of Array.isArray(documents) ? documents : []) {
    if (!doc || doc.status === 'trashed') continue;
    const title = String(doc.title || doc.id || 'ไม่ระบุชื่อ');
    const url = String(doc.url || '').trim();

    if (!/^https:\/\/.+/i.test(url)) {
      findings.push({ severity: 'error', id: doc.id || '', title, message: 'ลิงก์เอกสารไม่ใช่ HTTPS หรือว่างเปล่า' });
    } else {
      try {
        new URL(url);
      } catch {
        findings.push({ severity: 'error', id: doc.id || '', title, message: 'รูปแบบ URL ไม่ถูกต้อง' });
      }
      const norm = url.toLowerCase();
      if (seenUrls.has(norm)) {
        findings.push({ severity: 'warning', id: doc.id || '', title, message: 'ลิงก์ซ้ำกับเอกสาร: ' + seenUrls.get(norm) });
      } else {
        seenUrls.set(norm, title);
      }
    }

    if (doc.legalStatus === 'repealed' && !String(doc.supersededBy || '').trim()) {
      findings.push({ severity: 'warning', id: doc.id || '', title, message: 'สถานะ "ยกเลิกแล้ว" แต่ยังไม่ระบุลิงก์ฉบับที่มาแทนที่' });
    }
  }

  return {
    findings,
    summary: {
      total: findings.length,
      errors: findings.filter((f) => f.severity === 'error').length,
      warnings: findings.filter((f) => f.severity === 'warning').length,
    },
  };
}
