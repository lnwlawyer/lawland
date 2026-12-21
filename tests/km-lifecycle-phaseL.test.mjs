import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  buildVersionEntry,
  computeLineDiff,
  resolveSupersededTarget,
  findRelatedKnowledge,
  findDueForReview,
} from '../src/km-lifecycle.mjs';

test('buildVersionEntry sanitizes and bounds revision metadata', () => {
  const entry = buildVersionEntry({
    title: '  สรุปฎีกาครอบครองปรปักษ์  ',
    body: 'บรรทัดหนึ่ง',
    editorName: 'นิติกร A',
    note: 'อัปเดตเลขฎีกาใหม่',
    editedAt: '2026-12-20',
  });
  assert.equal(entry.title, 'สรุปฎีกาครอบครองปรปักษ์');
  assert.equal(entry.editorName, 'นิติกร A');
  assert.equal(entry.editedAt, '2026-12-20');
});

test('computeLineDiff distinguishes added, removed, and unchanged lines', () => {
  const diff = computeLineDiff('บรรทัดเดิม\nบรรทัดคงเดิม', 'บรรทัดคงเดิม\nบรรทัดใหม่');
  assert.ok(diff.some((d) => d.type === 'removed' && d.text === 'บรรทัดเดิม'));
  assert.ok(diff.some((d) => d.type === 'same' && d.text === 'บรรทัดคงเดิม'));
  assert.ok(diff.some((d) => d.type === 'added' && d.text === 'บรรทัดใหม่'));
});

test('resolveSupersededTarget resolves replacement document by id or URL for repealed/amended docs', () => {
  const docs = [
    { id: 'd1', title: 'ระเบียบเก่า 2555', legalStatus: 'repealed', replacedById: 'd2' },
    { id: 'd2', title: 'ระเบียบใหม่ 2567', legalStatus: 'active', url: 'https://example.com/new.pdf' },
  ];
  const res = resolveSupersededTarget(docs[0], docs);
  assert.equal(res.status, 'repealed');
  assert.equal(res.targetId, 'd2');
  assert.equal(res.targetTitle, 'ระเบียบใหม่ 2567');
  assert.equal(resolveSupersededTarget(docs[1], docs), null);
});

test('findRelatedKnowledge ranks related active items by shared tags and excludes self', () => {
  const target = { id: 'a1', title: 'โอนมรดกที่ดิน', tags: ['มรดก', 'โอนที่ดิน'] };
  const related = findRelatedKnowledge(
    target,
    {
      docs: [
        { id: 'd1', title: 'คู่มือรับมรดก', tags: ['มรดก'], legalStatus: 'active' },
        { id: 'd2', title: 'ระเบียบรังวัด', tags: ['รังวัด'], legalStatus: 'active' },
      ],
      articles: [
        target,
        { id: 'a2', title: 'แนวฎีกามรดกและโอนที่ดิน', tags: ['มรดก', 'โอนที่ดิน'], status: 'published' },
      ],
    },
    2
  );
  assert.equal(related.length, 2);
  assert.equal(related[0].id, 'a2');
  assert.equal(related[1].id, 'd1');
});

test('findDueForReview separates overdue and dueSoon items cleanly', () => {
  const res = findDueForReview(
    [
      { id: 'd1', title: 'เอกสารเลยกำหนด', reviewDueDate: '2026-11-01' },
      { id: 'd2', title: 'เอกสารใกล้ครบกำหนด', reviewDueDate: '2026-12-30' },
      { id: 'd3', title: 'เอกสารยังไม่ถึงกำหนด', reviewDueDate: '2027-06-01' },
    ],
    '2026-12-20',
    30
  );
  assert.equal(res.overdue.length, 1);
  assert.equal(res.overdue[0].id, 'd1');
  assert.equal(res.dueSoon.length, 1);
  assert.equal(res.dueSoon[0].id, 'd2');
});

test('Phase L wires lifecycle module, version history, related knowledge, superseded banner, and review CSS', () => {
  const app = fs.readFileSync('src/app.mjs', 'utf8');
  const css = fs.readFileSync('styles/main.css', 'utf8');

  assert.match(app, /km-lifecycle\.mjs/);
  assert.match(app, /computeLineDiff/);
  assert.match(app, /resolveSupersededTarget/);
  assert.match(app, /findRelatedKnowledge/);
  assert.match(app, /findDueForReview/);
  assert.match(app, /renderSupersededBannerIfNeeded/);

  assert.match(css, /\.km-supersede-banner/);
  assert.match(css, /\.km-version-history/);
  assert.match(css, /\.km-diff-added/);
  assert.match(css, /\.km-related-strip/);
});
