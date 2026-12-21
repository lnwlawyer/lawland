import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  parseTags,
  validateKmMetadata,
  parseBulkCsv,
  prepareBulkImport,
  generateBulkCsvTemplate,
  MAX_BULK_IMPORT_BATCH,
} from '../src/km-ingestion.mjs';
import { filterAdminDocuments } from '../admin-catalog.mjs';

const adminHtml = readFileSync(new URL('../admin-documents.html', import.meta.url), 'utf8');
const rules = readFileSync(new URL('../firestore/lawland.rules', import.meta.url), 'utf8');

test('parseTags trims, deduplicates Thai/English tags, and caps at 10 items', () => {
  const tags = parseTags(' มรดก, จำนอง ; มรดก , มาตรา 74, a, b, c, d, e, f, g, h, i ');
  assert.equal(tags.length, 10);
  assert.deepEqual(tags.slice(0, 3), ['มรดก', 'จำนอง', 'มาตรา 74']);
});

test('validateKmMetadata accepts valid optional legal fields and rejects invalid year/status/url', () => {
  const ok = validateKmMetadata({
    docNumber: 'มท 0515.1/ว 12345',
    buddhistYear: '2567',
    legalStatus: 'amended',
    tags: 'มรดก, โอนที่ดิน',
    supersededBy: 'https://example.com/new.pdf',
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.fields.buddhistYear, 2567);
  assert.equal(ok.fields.legalStatus, 'amended');
  assert.deepEqual(ok.fields.tags, ['มรดก', 'โอนที่ดิน']);

  const bad = validateKmMetadata({
    buddhistYear: '1999',
    legalStatus: 'unknown',
    supersededBy: 'javascript:alert(1)',
  });
  assert.equal(bad.ok, false);
  assert.equal(bad.errors.length, 3);
});

test('parseBulkCsv handles UTF-8 BOM, Thai text, and quoted commas', () => {
  const csv = generateBulkCsvTemplate();
  const rows = parseBulkCsv(csv);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].category, 'sub_example_id');
  assert.equal(rows[0].buddhistYear, '2567');
  assert.equal(rows[0].legalStatus, 'active');
});

test('prepareBulkImport validates categories, flags duplicates, and isolates invalid rows', () => {
  const rows = [
    { _rowNumber: 2, title: 'เอกสารใหม่ 1', category: 'sub_a', url: 'https://example.com/1.pdf', description: 'รายละเอียด 1', buddhistYear: '2567', legalStatus: 'active' },
    { _rowNumber: 3, title: 'เอกสารใหม่ 1', category: 'sub_a', url: 'https://example.com/2.pdf', description: 'ชื่อซ้ำในไฟล์' },
    { _rowNumber: 4, title: 'ลิงก์ซ้ำเดิม', category: 'sub_a', url: 'https://example.com/existing.pdf', description: 'ซ้ำกับ Firestore' },
    { _rowNumber: 5, title: 'หมวดผิด', category: 'unknown_sub', url: 'http://insecure.test/x.pdf', description: 'ไม่ผ่าน' },
  ];
  const result = prepareBulkImport(rows, {
    validCategoryIds: ['sub_a'],
    existingUrls: ['https://example.com/existing.pdf'],
    existingTitles: [],
  });
  assert.equal(result.summary.valid, 1);
  assert.equal(result.summary.duplicates, 2);
  assert.equal(result.summary.invalid, 1);
  assert.equal(result.validRows[0].payload.buddhistYear, 2567);
});

test('filterAdminDocuments supports legalStatus filter and docNumber/tags search', () => {
  const docs = [
    { title: 'พ.ร.บ. ที่ดิน', category: 'sub_a', status: 'published', legalStatus: 'active', docNumber: 'มท 0515/1', tags: ['โฉนด'] },
    { title: 'ระเบียบเก่า', category: 'sub_a', status: 'published', legalStatus: 'repealed', docNumber: 'มท 0515/2', tags: ['รังวัด'] },
  ];
  assert.equal(filterAdminDocuments(docs, 'published', '', 'active').length, 1);
  assert.equal(filterAdminDocuments(docs, 'published', '', 'repealed').length, 1);
  assert.equal(filterAdminDocuments(docs, 'all', 'รังวัด', 'all').length, 1);
  assert.equal(filterAdminDocuments(docs, 'all', '0515/1', 'all').length, 1);
});

test('admin-documents.html and firestore rules wire Phase A KM schema and bounded bulk import', () => {
  assert.equal(MAX_BULK_IMPORT_BATCH, 50);
  assert.ok(adminHtml.includes('id="bulkImportSection"'));
  assert.ok(adminHtml.includes('id="downloadCsvTemplate"'));
  assert.ok(adminHtml.includes('id="legalStatusFilter"'));
  assert.ok(adminHtml.includes('id="docNumber"'));
  assert.ok(rules.includes("'legalStatus'"));
  assert.ok(rules.includes("'buddhistYear'"));
  assert.ok(rules.includes("'tags'"));
});
