import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  applyMarkdownFormat,
  parseInlineSegments,
  parseFormattedBlocks,
  sortQuestionsWithPins,
  buildFaqFromQuestion,
  computeModerationCounts,
} from '../src/km-editorial.mjs';

test('applyMarkdownFormat inserts heading, bold, list, and legal callout safely', () => {
  const h = applyMarkdownFormat('เนื้อหา', 7, 7, 'heading');
  assert.match(h.value, /## หัวข้อย่อย/);

  const b = applyMarkdownFormat('มาตรา 1382', 0, 10, 'bold');
  assert.equal(b.value, '**มาตรา 1382**');

  const c = applyMarkdownFormat('', 0, 0, 'callout');
  assert.match(c.value, /^> /);
});

test('parseFormattedBlocks and parseInlineSegments structure headings, callouts, lists, and bold text', () => {
  const blocks = parseFormattedBlocks('## หลักกฎหมาย\n> ตาม **ป.พ.พ. มาตรา 1382** ต้องครอบครอง 10 ปี\n- ข้อ 1\n- ข้อ 2');
  assert.equal(blocks.length, 3);
  assert.equal(blocks[0].type, 'heading');
  assert.equal(blocks[1].type, 'callout');
  assert.equal(blocks[2].type, 'list');
  assert.equal(blocks[2].items.length, 2);

  const segs = parseInlineSegments(blocks[1].text);
  assert.ok(segs.some((s) => s.bold && s.text === 'ป.พ.พ. มาตรา 1382'));
});

test('sortQuestionsWithPins ranks pinned questions first and then by helpfulCount', () => {
  const sorted = sortQuestionsWithPins([
    { id: '1', pinned: false, helpfulCount: 10 },
    { id: '2', pinned: true, helpfulCount: 1 },
    { id: '3', pinned: false, helpfulCount: 25 },
  ]);
  assert.deepEqual(sorted.map((x) => x.id), ['2', '3', '1']);
});

test('buildFaqFromQuestion converts answered Q&A into published FAQ article', () => {
  const fail = buildFaqFromQuestion({ title: 'คำถาม', answer: '' });
  assert.equal(fail.ok, false);

  const ok = buildFaqFromQuestion({
    title: 'โอนมรดกต้องประกาศกี่วัน',
    detail: 'กรณีไม่มีผู้จัดการมรดก',
    answer: 'ต้องปิดประกาศมรดกเป็นเวลา 30 วัน',
    answerDocUrl: 'https://lawland.example.go.th/docs/a.pdf',
    tags: ['มรดก'],
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.article.kind, 'faq');
  assert.equal(ok.article.status, 'published');
  assert.match(ok.article.title, /^FAQ:/);
  assert.ok(ok.article.tags.includes('FAQ'));
});

test('computeModerationCounts calculates pending drafts and open questions', () => {
  const counts = computeModerationCounts({
    articles: [{ status: 'published' }, { status: 'draft' }, { status: 'draft' }],
    questions: [{ status: 'open' }, { status: 'answered' }],
  });
  assert.equal(counts.pendingDrafts, 2);
  assert.equal(counts.openQuestions, 1);
  assert.equal(counts.totalAdminAlerts, 3);
});

test('Phase J wires rich editor toolbar, moderation badges, pin/vote/FAQ, and print CSS', () => {
  const app = fs.readFileSync('src/app.mjs', 'utf8');
  const css = fs.readFileSync('styles/main.css', 'utf8');
  const rules = fs.readFileSync('firestore/lawland.rules', 'utf8');

  assert.match(app, /from '\.\/km-editorial\.mjs'/);
  assert.match(app, /km-editor-toolbar/);
  assert.match(app, /qaOpenBadge/);
  assert.match(app, /adminPendingBadge/);
  assert.match(app, /buildFaqFromQuestion/);
  assert.match(css, /@media print/);
  assert.match(rules, /'pinned','helpfulCount'/);
});
