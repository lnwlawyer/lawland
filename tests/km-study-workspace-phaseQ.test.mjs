import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  DEFAULT_QUICK_CARDS,
  stepQuickCardIndex,
  createCaseFolder,
  addItemToCaseFolder,
  exportCaseFolderSummary,
  saveHighlightClip,
  removeHighlightClip,
} from '../src/km-study-workspace.mjs';

test('stepQuickCardIndex cycles forward and backward across Quick Cards', () => {
  assert.ok(DEFAULT_QUICK_CARDS.length >= 3);
  assert.equal(stepQuickCardIndex(0, 1, 3), 1);
  assert.equal(stepQuickCardIndex(2, 1, 3), 0);
  assert.equal(stepQuickCardIndex(0, -1, 3), 2);
});

test('createCaseFolder, addItemToCaseFolder, and exportCaseFolderSummary manage personal cases cleanly', () => {
  const c1 = createCaseFolder([], 'เคสโอนมรดก แปลง 1234');
  assert.equal(c1.ok, true);
  const dup = createCaseFolder(c1.folders, 'เคสโอนมรดก แปลง 1234');
  assert.equal(dup.ok, false);

  const updated = addItemToCaseFolder(c1.folders, c1.folder.id, { id: 'd1', kind: 'doc', title: 'คู่มือโอนมรดก' });
  const deduped = addItemToCaseFolder(updated, c1.folder.id, { id: 'd1', kind: 'doc', title: 'คู่มือโอนมรดก' });
  assert.equal(deduped[0].items.length, 1);

  const md = exportCaseFolderSummary({ ...deduped[0], note: 'ตรวจสอบใบมรณบัตรแล้ว' });
  assert.match(md, /เคสโอนมรดก แปลง 1234/);
  assert.match(md, /คู่มือโอนมรดก/);
  assert.match(md, /ตรวจสอบใบมรณบัตรแล้ว/);
});

test('saveHighlightClip and removeHighlightClip deduplicate and delete saved legal quotes', () => {
  const s1 = saveHighlightClip([], { articleId: 'a1', articleTitle: 'สรุปฎีกา', quote: 'มาตรา 1382 ครอบครอง 10 ปี' });
  assert.equal(s1.ok, true);
  assert.equal(s1.highlights.length, 1);

  const s2 = saveHighlightClip(s1.highlights, { articleId: 'a1', articleTitle: 'สรุปฎีกา', quote: 'มาตรา 1382 ครอบครอง 10 ปี' });
  assert.equal(s2.duplicate, true);
  assert.equal(s2.highlights.length, 1);

  const removed = removeHighlightClip(s2.highlights, s1.clip.id);
  assert.equal(removed.length, 0);
});

test('Phase Q wires Quick Cards, highlight clipping, and CSS into app.mjs and main.css', () => {
  const app = fs.readFileSync('src/app.mjs', 'utf8');
  const css = fs.readFileSync('styles/main.css', 'utf8');

  assert.match(app, /km-study-workspace\.mjs/);
  assert.match(app, /DEFAULT_QUICK_CARDS/);
  assert.match(app, /saveHighlightClip/);
  assert.match(css, /\.km-quick-card/);
  assert.match(css, /\.km-clip-btn/);
});
