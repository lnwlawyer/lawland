import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readAppScript, readAppStyles } from './helpers/app-source.mjs';
import {
  matchesKmFilters,
  selectRecentUpdates,
  collectPopularTags,
  auditDocumentLinks,
  buildKmExtraText,
} from '../src/km-discovery.mjs';

const adminHtml = readFileSync(new URL('../admin-documents.html', import.meta.url), 'utf8');

test('matchesKmFilters filters by legalStatus, hideRepealed, buddhistYear, and tag', () => {
  const activeDoc = { title: 'พ.ร.บ.', legalStatus: 'active', buddhistYear: 2567, tags: ['มรดก', 'โฉนด'] };
  const repealedDoc = { title: 'ระเบียบเก่า', legalStatus: 'repealed', buddhistYear: 2550, tags: ['รังวัด'] };

  assert.equal(matchesKmFilters(activeDoc, { hideRepealed: true }), true);
  assert.equal(matchesKmFilters(repealedDoc, { hideRepealed: true }), false);
  assert.equal(matchesKmFilters(activeDoc, { year: '2567', tag: 'มรดก' }), true);
  assert.equal(matchesKmFilters(activeDoc, { year: '2566' }), false);
  assert.equal(buildKmExtraText({ docNumber: 'มท 0515/1', buddhistYear: 2567, tags: ['โฉนด'] }), 'มท 0515/1 2567 โฉนด');
});

test('selectRecentUpdates orders published documents newest-first and ignores trashed/drafts', () => {
  const docs = [
    { title: 'เก่า', status: 'published', url: 'https://example.com/1', updatedAt: 1000, buddhistYear: 2565 },
    { title: 'ใหม่สุด', status: 'published', url: 'https://example.com/2', updatedAt: 3000, buddhistYear: 2567 },
    { title: 'ถังขยะ', status: 'trashed', url: 'https://example.com/3', updatedAt: 9999 },
    { title: 'ฉบับร่าง', status: 'draft', url: 'https://example.com/4', updatedAt: 9999 },
  ];
  const recent = selectRecentUpdates(docs, 5);
  assert.equal(recent.length, 2);
  assert.equal(recent[0].title, 'ใหม่สุด');
  assert.equal(recent[1].title, 'เก่า');
});

test('collectPopularTags ranks tags by usage frequency', () => {
  const tags = collectPopularTags([
    { status: 'published', tags: ['มรดก', 'โฉนด'] },
    { status: 'published', tags: ['มรดก', 'จำนอง'] },
    { status: 'trashed', tags: ['จำนอง', 'จำนอง'] },
  ]);
  assert.equal(tags[0].tag, 'มรดก');
  assert.equal(tags[0].count, 2);
});

test('auditDocumentLinks flags non-HTTPS URLs, duplicate URLs, and repealed docs without replacement link', () => {
  const audit = auditDocumentLinks([
    { id: '1', title: 'เอกสารถูกต้อง', status: 'published', url: 'https://example.com/a.pdf', legalStatus: 'active' },
    { id: '2', title: 'ลิงก์ซ้ำ', status: 'published', url: 'https://example.com/a.pdf', legalStatus: 'active' },
    { id: '3', title: 'ลิงก์ไม่ปลอดภัย', status: 'published', url: 'http://insecure.test/b.pdf' },
    { id: '4', title: 'ยกเลิกไม่ระบุฉบับใหม่', status: 'published', url: 'https://example.com/c.pdf', legalStatus: 'repealed' },
  ]);
  assert.equal(audit.summary.errors, 1);
  assert.equal(audit.summary.warnings, 2);
  assert.equal(audit.summary.total, 3);
});

test('Phase B wires KM discovery filters in app.mjs, badge styles in main.css, and link audit in admin-documents.html', () => {
  const appJs = readAppScript();
  const css = readAppStyles();
  assert.ok(appJs.includes("from './km-discovery.mjs'"));
  assert.ok(appJs.includes('globalLegalStatusFilter'));
  assert.ok(css.includes('.km-badge-repealed'));
  assert.ok(adminHtml.includes('id="runLinkHealthCheck"'));
  assert.ok(adminHtml.includes('auditDocumentLinks'));
});
