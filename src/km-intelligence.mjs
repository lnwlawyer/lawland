// Phase D: KM Search Analytics (Zero-Result Insights) & Grounded AI Legal KM Assistant
// Pure, framework-free ES module for LawLand KM.

export const LEGAL_AI_DISCLAIMER =
  'คำตอบเบื้องต้นอ้างอิงจากเอกสารและบทความในคลัง LawLand เท่านั้น โปรดตรวจสอบตัวบท กฎกระทรวง และหนังสือเวียนฉบับเต็มก่อนนำไปใช้อ้างอิงทางกฎหมาย';

export function normalizeTelemetryQuery(raw) {
  return String(raw || '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 120);
}

/**
 * Aggregates anonymized search telemetry events into KPIs, top queries, and zero-result gaps.
 */
export function aggregateSearchInsights(events = [], { topLimit = 15 } = {}) {
  if (!Array.isArray(events)) {
    return { totalSearches: 0, zeroResultCount: 0, zeroResultRate: 0, topQueries: [], zeroResultGaps: [] };
  }
  const allCounts = new Map();
  const zeroCounts = new Map();
  let totalSearches = 0;
  let zeroResultCount = 0;

  for (const ev of events) {
    if (!ev || typeof ev !== 'object') continue;
    const q = normalizeTelemetryQuery(ev.query);
    if (q.length < 2) continue;
    const key = q.toLocaleLowerCase('th');
    totalSearches++;
    const prev = allCounts.get(key) || { query: q, count: 0, zeroCount: 0 };
    prev.count++;
    const resultCount = Number(ev.resultCount);
    if (Number.isFinite(resultCount) && resultCount === 0) {
      zeroResultCount++;
      prev.zeroCount++;
      const z = zeroCounts.get(key) || { query: q, count: 0 };
      z.count++;
      zeroCounts.set(key, z);
    }
    allCounts.set(key, prev);
  }

  const sortDesc = (a, b) => b.count - a.count || a.query.localeCompare(b.query, 'th');
  const topQueries = [...allCounts.values()].sort(sortDesc).slice(0, topLimit);
  const zeroResultGaps = [...zeroCounts.values()].sort(sortDesc).slice(0, topLimit);
  const zeroResultRate = totalSearches > 0 ? Math.round((zeroResultCount / totalSearches) * 1000) / 10 : 0;

  return {
    totalSearches,
    zeroResultCount,
    zeroResultRate,
    topQueries,
    zeroResultGaps,
  };
}

function tokenizeQuery(text) {
  return String(text || '')
    .trim()
    .toLocaleLowerCase('th')
    .split(/[\s,.;:!?()[\]{}"'/?]+/)
    .filter((t) => t.length >= 2);
}

/**
 * Retrieves the most relevant published documents & KM articles for a legal question.
 * Prioritizes active/amended documents and penalizes repealed documents unless requested.
 */
export function retrieveGroundedContext(question, { documents = [], articles = [], maxItems = 6 } = {}) {
  const tokens = tokenizeQuery(question);
  if (!tokens.length) return [];
  const wantsRepealed = tokens.some((t) => t.includes('ยกเลิก') || t.includes('เดิม'));
  const scored = [];

  for (const doc of Array.isArray(documents) ? documents : []) {
    if (!doc || typeof doc !== 'object') continue;
    if (doc.status && doc.status !== 'published') continue;
    const title = String(doc.title || doc.docName || '').trim();
    const url = String(doc.url || doc.docUrl || '').trim();
    if (!title || !/^https?:\/\//i.test(url)) continue;

    const titleLow = title.toLocaleLowerCase('th');
    const extraLow = [
      doc.category || '',
      doc.docNumber || '',
      doc.buddhistYear ? String(doc.buddhistYear) : '',
      doc.description || '',
      ...(Array.isArray(doc.tags) ? doc.tags : []),
    ]
      .join(' ')
      .toLocaleLowerCase('th');

    let score = 0;
    for (const token of tokens) {
      if (titleLow.includes(token)) score += 3;
      if (extraLow.includes(token)) score += 1.5;
    }
    if (score <= 0) continue;

    const legalStatus = doc.legalStatus || 'active';
    if (legalStatus === 'repealed' && !wantsRepealed) score *= 0.35;
    if (legalStatus === 'active') score += 0.5;

    scored.push({
      sourceType: 'document',
      title,
      url,
      category: String(doc.category || ''),
      docNumber: String(doc.docNumber || ''),
      buddhistYear: doc.buddhistYear || null,
      legalStatus,
      snippet: String(doc.description || '').slice(0, 220),
      score,
    });
  }

  for (const art of Array.isArray(articles) ? articles : []) {
    if (!art || typeof art !== 'object') continue;
    if (art.status && art.status !== 'published') continue;
    const title = String(art.title || '').trim();
    if (!title) continue;

    const titleLow = title.toLocaleLowerCase('th');
    const bodyLow = [
      art.summary || '',
      art.body || '',
      ...(Array.isArray(art.tags) ? art.tags : []),
    ]
      .join(' ')
      .toLocaleLowerCase('th');

    let score = 0;
    for (const token of tokens) {
      if (titleLow.includes(token)) score += 3.5;
      if (bodyLow.includes(token)) score += 2;
    }
    if (score <= 0) continue;

    scored.push({
      sourceType: 'article',
      kind: String(art.kind || 'case-brief'),
      title,
      url: /^https:\/\//i.test(String(art.relatedDocUrl || '')) ? String(art.relatedDocUrl) : '',
      snippet: String(art.summary || art.body || '').slice(0, 280),
      score: score + 0.8,
    });
  }

  return scored
    .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title, 'th'))
    .slice(0, maxItems);
}

/**
 * Builds a structured RAG prompt payload suitable for a secure HTTPS Cloud Function / Gemini API backend.
 */
export function buildLegalAiPromptPayload(question, matches = []) {
  return {
    question: normalizeTelemetryQuery(question),
    systemInstruction:
      'คุณคือผู้ช่วยค้นหากฎหมายที่ดิน LawLand ตอบคำถามโดยอ้างอิงจากเอกสารและบทความในบริบทที่ให้มาเท่านั้น หากไม่พบข้อมูลให้แจ้งตรงๆ และระบุสถานะกฎหมายเสมอหากเป็นฉบับแก้ไขหรือยกเลิก',
    citations: (Array.isArray(matches) ? matches : []).map((m, idx) => ({
      index: idx + 1,
      sourceType: m.sourceType,
      title: m.title,
      docNumber: m.docNumber || '',
      buddhistYear: m.buddhistYear || null,
      legalStatus: m.legalStatus || 'active',
      snippet: m.snippet || '',
      url: m.url || '',
    })),
  };
}

/**
 * Composes an immediate, deterministic grounded summary from retrieved LawLand sources
 * when no external LLM backend endpoint is configured.
 */
export function composeLocalGroundedAnswer(question, matches = []) {
  const cleanQ = normalizeTelemetryQuery(question);
  if (!cleanQ) {
    return {
      answer: 'กรุณาพิมพ์คำถามหรือคำสำคัญทางกฎหมายที่ดินที่ต้องการค้นหา',
      citations: [],
      hasRepealedWarning: false,
    };
  }
  if (!Array.isArray(matches) || matches.length === 0) {
    return {
      answer:
        'ไม่พบเอกสารหรือบทความ KM ที่ตรงกับคำถาม "' +
        cleanQ +
        '" ในข้อมูลที่โหลดอยู่ แนะนำให้ลองใช้คำสำคัญสั้นลง หรือเปิดหน้า "ค้นหาทุกหมวด" เพื่อให้ระบบโหลดเอกสารเพิ่มเติม',
      citations: [],
      hasRepealedWarning: false,
    };
  }
  const hasRepealedWarning = matches.some((m) => m.legalStatus === 'repealed');
  const lines = [
    'พบข้อมูลอ้างอิงที่เกี่ยวข้องกับ "' + cleanQ + '" จำนวน ' + matches.length + ' รายการในคลัง LawLand:',
  ];
  matches.forEach((m, idx) => {
    const tag =
      m.sourceType === 'article'
        ? '[บทความ KM]'
        : m.legalStatus === 'repealed'
          ? '[ยกเลิกแล้ว]'
          : m.legalStatus === 'amended'
            ? '[แก้ไขเพิ่มเติม]'
            : '[บังคับใช้อยู่]';
    const refMeta = [m.docNumber, m.buddhistYear ? 'พ.ศ. ' + m.buddhistYear : ''].filter(Boolean).join(' · ');
    lines.push(
      `${idx + 1}. ${tag} ${m.title}${refMeta ? ` (${refMeta})` : ''}${m.snippet ? ' — ' + m.snippet : ''}`
    );
  });
  if (hasRepealedWarning) {
    lines.push('หมายเหตุ: มีเอกสารบางรายการที่มีสถานะ "ยกเลิกแล้ว" โปรดตรวจสอบฉบับแก้ไขหรือฉบับที่มาแทนที่ก่อนนำไปใช้งาน');
  }
  lines.push(LEGAL_AI_DISCLAIMER);
  return {
    answer: lines.join('\n'),
    citations: matches,
    hasRepealedWarning,
  };
}

/**
 * Generates a formula-safe CSV string for KM analytics export.
 */
export function buildAnalyticsCsv(insights) {
  const safeCell = (val) => {
    let s = String(val ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  };
  const rows = [['type', 'query', 'total_count', 'zero_result_count']];
  for (const item of insights?.zeroResultGaps || []) {
    rows.push(['zero_result_gap', item.query, item.count, item.count]);
  }
  for (const item of insights?.topQueries || []) {
    rows.push(['top_query', item.query, item.count, item.zeroCount || 0]);
  }
  return '\uFEFF' + rows.map((r) => r.map(safeCell).join(',')).join('\n') + '\n';
}
