import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readAppScript, readAppStyles } from './helpers/app-source.mjs';
import {
  QA_STATUS_LABELS,
  validateQuestionPayload,
  validateAnswerPayload,
  filterLegalQuestions,
} from '../src/km-qa.mjs';

const rules = readFileSync(new URL('../firestore/lawland.rules', import.meta.url), 'utf8');

test('validateQuestionPayload validates title, detail, and deduplicates tags', () => {
  const ok = validateQuestionPayload({
    title: 'ขอทราบขั้นตอนการแบ่งแยกโฉนดที่ดินกรณีมีชื่อร่วม',
    detail: 'หากเจ้าของรวม 3 คนต้องการแบ่งแยกโฉนด ต้องใช้เอกสารอะไรบ้าง',
    tags: 'แบ่งแยก, โฉนด, แบ่งแยก',
  });
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.payload.tags, ['แบ่งแยก', 'โฉนด']);
  assert.equal(ok.payload.status, 'open');

  const bad = validateQuestionPayload({ title: 'สั้น', detail: '' });
  assert.equal(bad.ok, false);
  assert.equal(bad.errors.length, 2);
});

test('validateAnswerPayload validates answer text and optional HTTPS reference link', () => {
  const ok = validateAnswerPayload({
    answer: 'ต้องยื่นคำขอรังวัดแบ่งแยกพร้อมความยินยอมของเจ้าของรวมทุกคน',
    answerDocUrl: 'https://lawland.example.go.th/docs/split.pdf',
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.payload.status, 'answered');

  const bad = validateAnswerPayload({ answer: 'ok', answerDocUrl: 'http://bad.test/a.pdf' });
  assert.equal(bad.ok, false);
  assert.equal(bad.errors.length, 2);
});

test('filterLegalQuestions filters by status and Thai multi-term query', () => {
  assert.equal(Object.keys(QA_STATUS_LABELS).length, 3);
  const threads = [
    { title: 'โอนมรดกไม่มีพินัยกรรม', detail: 'ต้องตั้งผู้จัดการมรดกไหม', status: 'answered', answer: 'กรณีไม่มีผู้คัดค้านสามารถประกาศ 30 วันได้', tags: ['มรดก'] },
    { title: 'รังวัดสอบเขตข้างเคียงไม่มา', detail: 'ต้องดำเนินการอย่างไร', status: 'open', answer: '', tags: ['รังวัด'] },
  ];
  assert.equal(filterLegalQuestions(threads, { status: 'open' }).length, 1);
  assert.equal(filterLegalQuestions(threads, { query: 'ประกาศ 30' }).length, 1);
});

test('Phase H wires Firestore rules, in-app article composer, and Legal Q&A board', () => {
  const appJs = readAppScript();
  const css = readAppStyles();

  assert.match(rules, /match \/legalQuestions\/\{questionId\}/);
  assert.match(rules, /validLegalQuestion\(\)/);
  assert.match(rules, /status=='draft'/);

  assert.ok(appJs.includes("from './km-qa.mjs'"));
  assert.ok(appJs.includes('data-content-id="km-qa"'));
  assert.ok(appJs.includes('id="kmArticleComposer"'));
  assert.ok(appJs.includes('id="qaAskForm"'));
  assert.ok(css.includes('.km-qa-card'));
  assert.ok(css.includes('.km-composer-box'));
});
