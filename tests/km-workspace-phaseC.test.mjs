import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readAppScript, readAppStyles } from './helpers/app-source.mjs';
import {
  mergeReaderWorkspaces,
  validateArticlePayload,
  filterKnowledgeArticles,
  ARTICLE_KIND_LABELS,
} from '../src/km-workspace.mjs';

const rules = readFileSync(new URL('../firestore/lawland.rules', import.meta.url), 'utf8');
const adminArticlesHtml = readFileSync(new URL('../admin-articles.html', import.meta.url), 'utf8');

test('mergeReaderWorkspaces deduplicates URLs, preserves local priority, and combines notes safely', () => {
  const merged = mergeReaderWorkspaces(
    {
      recent: [{ name: 'ฉบับใหม่', url: 'https://example.com/1' }],
      later: [{ name: 'อ่านทีหลัง 1', url: 'https://example.com/a' }],
      notes: { 'https://example.com/1': 'โน้ตในเครื่อง' },
    },
    {
      recent: [
        { name: 'ฉบับเก่าซ้ำ', url: 'https://example.com/1' },
        { name: 'จากมือถือ', url: 'https://example.com/2' },
      ],
      later: [{ name: 'อ่านทีหลัง 2', url: 'https://example.com/b' }],
      notes: {
        'https://example.com/1': 'โน้ตเก่าบนคลาวด์',
        'https://example.com/2': 'โน้ตเฉพาะบนคลาวด์',
      },
    }
  );

  assert.equal(merged.recent.length, 2);
  assert.equal(merged.recent[0].name, 'ฉบับใหม่');
  assert.equal(merged.recent[1].url, 'https://example.com/2');
  assert.equal(merged.later.length, 2);
  assert.equal(merged.notes['https://example.com/1'], 'โน้ตในเครื่อง');
  assert.equal(merged.notes['https://example.com/2'], 'โน้ตเฉพาะบนคลาวด์');
});

test('validateArticlePayload validates kind, required text, HTTPS link, and deduplicates tags', () => {
  const good = validateArticlePayload({
    kind: 'case-brief',
    title: 'สรุปฎีกา 1245/2566',
    summary: 'แนววินิจฉัยการครอบครองปรปักษ์',
    body: 'รายละเอียดข้อเท็จจริงและข้อกฎหมาย',
    relatedDocUrl: 'https://example.com/deka-1245.pdf',
    tags: 'ครอบครองปรปักษ์, โฉนด, ครอบครองปรปักษ์',
  });
  assert.equal(good.ok, true);
  assert.deepEqual(good.payload.tags, ['ครอบครองปรปักษ์', 'โฉนด']);

  const bad = validateArticlePayload({
    kind: 'invalid-kind',
    title: '',
    summary: '',
    body: '',
    relatedDocUrl: 'http://insecure.example.com/doc.pdf',
  });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.length >= 4);
});

test('filterKnowledgeArticles filters published articles by kind, Thai search terms, and tag', () => {
  const articles = [
    {
      title: 'สรุปฎีกา 1245/2566',
      kind: 'case-brief',
      summary: 'ครอบครองปรปักษ์ที่ดินมีโฉนด',
      body: 'มาตรา 1382 ประมวลกฎหมายแพ่ง',
      tags: ['ครอบครองปรปักษ์', 'โฉนด'],
      status: 'published',
    },
    {
      title: 'ขั้นตอนจดทะเบียนโอนมรดก',
      kind: 'sop',
      summary: 'คู่มือเจ้าหน้าที่รับคำขอโอนมรดก',
      body: 'ตรวจเอกสารคำสั่งศาลตั้งผู้จัดการมรดก',
      tags: ['มรดก', 'SOP'],
      status: 'published',
    },
    {
      title: 'ร่างบทความยังไม่เผยแพร่',
      kind: 'faq',
      summary: 'มรดก',
      body: 'มรดก',
      tags: ['มรดก'],
      status: 'draft',
    },
  ];

  assert.equal(Object.keys(ARTICLE_KIND_LABELS).length, 3);
  const onlySop = filterKnowledgeArticles(articles, { kind: 'sop' });
  assert.equal(onlySop.length, 1);
  assert.equal(onlySop[0].title, 'ขั้นตอนจดทะเบียนโอนมรดก');

  const searchRes = filterKnowledgeArticles(articles, { query: '1382 ปรปักษ์' });
  assert.equal(searchRes.length, 1);
  assert.equal(searchRes[0].kind, 'case-brief');

  const tagRes = filterKnowledgeArticles(articles, { tag: 'มรดก' });
  assert.equal(tagRes.length, 1);
});

test('Phase C wires Firestore rules, cloud workspace sync, Knowledge Hub view, and Admin Articles editor', () => {
  const appJs = readAppScript();
  const css = readAppStyles();

  assert.match(rules, /match \/userWorkspaces\/\{uid\}/);
  assert.match(rules, /request\.auth\.uid == uid/);
  assert.match(rules, /match \/knowledgeArticles\/\{articleId\}/);

  assert.ok(appJs.includes("from './km-workspace.mjs'"));
  assert.ok(appJs.includes('data-content-id="km-articles"'));
  assert.ok(appJs.includes('id="syncWorkspaceBtn"'));
  assert.ok(appJs.includes('id="kmArticleSearch"'));
  assert.ok(css.includes('.km-article-card'));

  assert.ok(adminArticlesHtml.includes('id="articleEditor"'));
  assert.ok(adminArticlesHtml.includes('getIdTokenResult(true)'));
  assert.ok(adminArticlesHtml.includes('knowledgeArticles'));
});
