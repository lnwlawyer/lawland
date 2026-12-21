import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  normalizeReadingTheme,
  extractArticleHeadings,
  buildCleanCitation,
  searchUnifiedQuickItems,
} from '../src/km-minimal-ux.mjs';

test('normalizeReadingTheme restricts values to light, sepia, or dark', () => {
  assert.equal(normalizeReadingTheme('sepia'), 'sepia');
  assert.equal(normalizeReadingTheme('DARK'), 'dark');
  assert.equal(normalizeReadingTheme('unknown'), 'light');
  assert.equal(normalizeReadingTheme(''), 'light');
});

test('extractArticleHeadings builds sequential section anchors from H2 markdown headings', () => {
  const md = [
    'บทนำทั่วไป',
    '## หลักกฎหมายที่เกี่ยวข้อง',
    'เนื้อหาส่วนแรก',
    '## แนวคำพิพากษาศาลฎีกา',
    '- รายการย่อย',
    '## ข้อควรระวัง',
  ].join('\n');
  const headings = extractArticleHeadings(md);
  assert.deepEqual(headings, [
    { id: 'sec-1', title: 'หลักกฎหมายที่เกี่ยวข้อง' },
    { id: 'sec-2', title: 'แนวคำพิพากษาศาลฎีกา' },
    { id: 'sec-3', title: 'ข้อควรระวัง' },
  ]);
});

test('buildCleanCitation formats minimalist Thai citation string', () => {
  const out = buildCleanCitation({
    title: 'สรุปฎีกาครอบครองปรปักษ์',
    legalRef: 'ฎ. 1234/2567',
    category: 'สรุปฎีกา',
    url: 'https://example.com/#article=a1',
  });
  assert.equal(
    out,
    'สรุปฎีกาครอบครองปรปักษ์ (ฎ. 1234/2567) — สรุปฎีกา https://example.com/#article=a1'
  );
  assert.equal(buildCleanCitation({ title: '' }), '');
});

test('searchUnifiedQuickItems searches across menus, articles, and Q&A threads', () => {
  const res = searchUnifiedQuickItems('มรดก', {
    shortcuts: [{ id: 'home', title: 'หน้าหลัก', group: 'หลัก' }],
    articles: [{ id: 'a1', title: 'คู่มือรับโอนมรดกที่ดิน', type: 'SOP' }],
    questions: [{ id: 'q1', title: 'ถามเรื่องค่าธรรมเนียมมรดก', body: 'ต้องใช้เอกสารอะไร' }],
  });
  assert.equal(res.length, 2);
  assert.deepEqual(
    res.map((x) => x.kind),
    ['article', 'qa']
  );
});

test('Phase K wires minimal topbar search, sepia/focus reading modes, auto TOC, and clean citation', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const app = fs.readFileSync('src/app.mjs', 'utf8');
  const css = fs.readFileSync('styles/main.css', 'utf8');

  assert.match(html, /id="topbarQuickSearchBtn"/);
  assert.match(html, /id="quickSepiaThemeBtn"/);
  assert.match(html, /id="quickFocusModeBtn"/);

  assert.match(app, /km-minimal-ux\.mjs/);
  assert.match(app, /extractArticleHeadings/);
  assert.match(app, /buildCleanCitation/);
  assert.match(app, /toggleReadingFocusMode/);
  assert.match(app, /searchUnifiedQuickItems/);

  assert.match(css, /\.topbar-search-icon-btn/);
  assert.match(css, /data-reading-theme="sepia"/);
  assert.match(css, /body\.km-focus-mode/);
  assert.match(css, /\.km-article-toc/);
});
