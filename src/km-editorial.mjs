// Phase J: Editorial Rich Formatting, Moderation Queue, Pin/Vote & Q&A-to-FAQ Conversion
// Pure, framework-free ES module for LawLand KM.

/**
 * Inserts safe Markdown formatting syntax around the selected range in an article editor.
 */
export function applyMarkdownFormat(text, start, end, action) {
  const src = String(text || '');
  const s = Math.max(0, Math.min(src.length, Number(start) || 0));
  const e = Math.max(s, Math.min(src.length, Number(end) || s));
  const selected = src.slice(s, e);
  let insert = selected;
  let offsetStart = s;
  let offsetEnd = e;

  if (action === 'heading') {
    const label = selected || 'หัวข้อย่อย';
    insert = (s > 0 && src[s - 1] !== '\n' ? '\n' : '') + '## ' + label;
    offsetStart = s + insert.length - label.length;
    offsetEnd = s + insert.length;
  } else if (action === 'bold') {
    const label = selected || 'ข้อความสำคัญ';
    insert = '**' + label + '**';
    offsetStart = s + 2;
    offsetEnd = s + 2 + label.length;
  } else if (action === 'list') {
    const lines = (selected || 'รายการที่ 1\nรายการที่ 2').split('\n').map((l) => (l.startsWith('- ') ? l : '- ' + l));
    insert = (s > 0 && src[s - 1] !== '\n' ? '\n' : '') + lines.join('\n');
    offsetStart = s;
    offsetEnd = s + insert.length;
  } else if (action === 'callout') {
    const label = selected || 'หลักกฎหมาย / ข้อสังเกตสำคัญ';
    insert = (s > 0 && src[s - 1] !== '\n' ? '\n' : '') + '> ' + label;
    offsetStart = s + insert.length - label.length;
    offsetEnd = s + insert.length;
  }

  return {
    value: src.slice(0, s) + insert + src.slice(e),
    cursorStart: offsetStart,
    cursorEnd: offsetEnd,
  };
}

/**
 * Splits inline **bold** segments safely without HTML injection.
 */
export function parseInlineSegments(text) {
  const src = String(text || '');
  const parts = [];
  const regex = /\*\*([^*]+)\*\*/g;
  let last = 0;
  let m;
  while ((m = regex.exec(src)) !== null) {
    if (m.index > last) parts.push({ bold: false, text: src.slice(last, m.index) });
    parts.push({ bold: true, text: m[1] });
    last = m.index + m[0].length;
  }
  if (last < src.length) parts.push({ bold: false, text: src.slice(last) });
  return parts.length ? parts : [{ bold: false, text: src }];
}

/**
 * Parses article body text into structured, XSS-safe blocks (heading, callout, list, paragraph).
 */
export function parseFormattedBlocks(rawText) {
  const lines = String(rawText || '').replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let listItems = [];

  const flushList = () => {
    if (listItems.length) {
      blocks.push({ type: 'list', items: listItems });
      listItems = [];
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      continue;
    }
    if (line.startsWith('## ')) {
      flushList();
      blocks.push({ type: 'heading', text: line.slice(3).trim() });
    } else if (line.startsWith('> ')) {
      flushList();
      blocks.push({ type: 'callout', text: line.slice(2).trim() });
    } else if (line.startsWith('- ') || line.startsWith('* ')) {
      listItems.push(line.slice(2).trim());
    } else {
      flushList();
      blocks.push({ type: 'paragraph', text: line });
    }
  }
  flushList();
  return blocks;
}

/**
 * Sorts Legal Q&A threads so pinned items appear first, followed by helpful votes.
 */
export function sortQuestionsWithPins(questions = []) {
  if (!Array.isArray(questions)) return [];
  return [...questions].sort((a, b) => {
    const pinDiff = (b?.pinned ? 1 : 0) - (a?.pinned ? 1 : 0);
    if (pinDiff !== 0) return pinDiff;
    const voteDiff = (Number(b?.helpfulCount) || 0) - (Number(a?.helpfulCount) || 0);
    if (voteDiff !== 0) return voteDiff;
    return 0;
  });
}

/**
 * Converts an answered Legal Q&A thread into a ready-to-publish FAQ article payload.
 */
export function buildFaqFromQuestion(question = {}) {
  const qTitle = String(question.title || '').trim();
  const qDetail = String(question.detail || '').trim();
  const qAnswer = String(question.answer || question.answerText || '').trim();
  if (!qTitle || !qAnswer) {
    return { ok: false, error: 'ต้องมีหัวข้อคำถามและคำตอบก่อนแปลงเป็นบทความ FAQ' };
  }
  const title = (qTitle.startsWith('FAQ:') ? qTitle : 'FAQ: ' + qTitle).slice(0, 180);
  const summary = qAnswer.replace(/\s+/g, ' ').slice(0, 220);
  const body = '## คำถาม\n' + (qDetail || qTitle) + '\n\n## แนวทางคำตอบทางการ\n> ' + qAnswer;
  const tags = Array.isArray(question.tags) ? [...new Set(['FAQ', ...question.tags])].slice(0, 10) : ['FAQ'];
  const relatedDocUrl = typeof question.answerDocUrl === 'string' && /^https:\/\//i.test(question.answerDocUrl)
    ? question.answerDocUrl
    : '';

  return {
    ok: true,
    article: {
      kind: 'faq',
      title,
      summary,
      body: body.slice(0, 12000),
      relatedDocUrl,
      tags,
      status: 'published',
    },
  };
}

/**
 * Computes live sidebar and admin moderation alert counts.
 */
export function computeModerationCounts({ articles = [], questions = [] } = {}) {
  const pendingDrafts = Array.isArray(articles)
    ? articles.filter((a) => a && a.status === 'draft').length
    : 0;
  const openQuestions = Array.isArray(questions)
    ? questions.filter((q) => q && (q.status || 'open') === 'open').length
    : 0;
  return {
    pendingDrafts,
    openQuestions,
    totalAdminAlerts: pendingDrafts + openQuestions,
  };
}
