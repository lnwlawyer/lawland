import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { validateArticleCommentPayload, sortArticleComments } from '../src/km-qa.mjs';

test('validateArticleCommentPayload validates body length and reply metadata', () => {
  const bad = validateArticleCommentPayload({ body: 'a' });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.length > 0);

  const ok = validateArticleCommentPayload({
    body: '  ขอบคุณสำหรับสรุปฎีกาครับ ชัดเจนมาก  ',
    replyToNumber: 2,
    replyToAuthor: 'สมชาย',
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.payload.body, 'ขอบคุณสำหรับสรุปฎีกาครับ ชัดเจนมาก');
  assert.equal(ok.payload.replyToNumber, 2);
  assert.equal(ok.payload.replyToAuthor, 'สมชาย');

  const invalidNum = validateArticleCommentPayload({
    body: 'ทดสอบความเห็นปกติ',
    replyToNumber: -5,
  });
  assert.equal(invalidNum.ok, true);
  assert.equal(invalidNum.payload.replyToNumber, 0);
});

test('sortArticleComments orders oldest-first and assigns 1-based commentNumber', () => {
  const sorted = sortArticleComments([
    { id: 'c2', body: 'คห.สอง', createdAt: { seconds: 200 } },
    { id: 'c1', body: 'คห.แรก', createdAt: { seconds: 100 } },
    { id: 'c3', body: 'คห.สาม', createdAt: { seconds: 300 } },
  ]);
  assert.deepEqual(sorted.map((x) => x.id), ['c1', 'c2', 'c3']);
  assert.deepEqual(sorted.map((x) => x.commentNumber), [1, 2, 3]);
});

test('Phase I wires Firestore article comments rules, UI rendering, and webboard CSS', () => {
  const rules = fs.readFileSync('firestore/lawland.rules', 'utf8');
  const app = fs.readFileSync('src/app.mjs', 'utf8');
  const css = fs.readFileSync('styles/main.css', 'utf8');

  assert.match(rules, /function validArticleComment\(\)/);
  assert.match(rules, /match \/comments\/\{commentId\}/);
  assert.match(app, /loadArticleComments/);
  assert.match(app, /renderArticleCommentsSection/);
  assert.match(app, /articleCommentsCache\.clear\(\)/);
  assert.match(css, /\.km-article-comments/);
  assert.match(css, /\.km-comment-item/);
  assert.match(css, /\.km-comments-toggle/);
});
