import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  DEFAULT_CURATED_COLLECTIONS,
  DEFAULT_FIELD_CHECKLISTS,
  computeChecklistProgress,
  recordArticleFeedback,
  summarizeKnowledgeGaps,
} from '../src/km-actionable.mjs';

test('DEFAULT_CURATED_COLLECTIONS and DEFAULT_FIELD_CHECKLISTS provide ready-to-use KM kits', () => {
  assert.ok(DEFAULT_CURATED_COLLECTIONS.length >= 2);
  assert.ok(DEFAULT_FIELD_CHECKLISTS.length >= 2);
  assert.ok(DEFAULT_FIELD_CHECKLISTS[0].items.length >= 3);
});

test('computeChecklistProgress calculates checked counts and percentage accurately', () => {
  const items = ['โฉนด', 'มรณบัตร', 'บัตรประชาชน', 'พินัยกรรม'];
  const mid = computeChecklistProgress(items, [0, 2]);
  assert.deepEqual(mid, { total: 4, checked: 2, percent: 50, isComplete: false });

  const done = computeChecklistProgress(items, [0, 1, 2, 3, 99]);
  assert.deepEqual(done, { total: 4, checked: 4, percent: 100, isComplete: true });
});

test('recordArticleFeedback and summarizeKnowledgeGaps track votes and rank articles needing improvement', () => {
  let state = {};
  state = recordArticleFeedback(state, 'a1', 'helpful').map;
  state = recordArticleFeedback(state, 'a1', 'helpful').map;
  state = recordArticleFeedback(state, 'a2', 'needs_more').map;
  const r = recordArticleFeedback(state, 'a2', 'needs_more');
  assert.equal(r.stats.needsMore, 2);
  assert.equal(r.stats.helpfulRate, 0);

  const gaps = summarizeKnowledgeGaps(
    [
      { id: 'a1', title: 'บทความครบแล้ว' },
      { id: 'a2', title: 'บทความที่ควรเพิ่มเติม' },
    ],
    r.map
  );
  assert.equal(gaps.length, 1);
  assert.equal(gaps[0].id, 'a2');
  assert.equal(gaps[0].needsMore, 2);
});

test('Phase N wires actionable toolkit, checklists, article feedback, and CSS', () => {
  const app = fs.readFileSync('src/app.mjs', 'utf8');
  const css = fs.readFileSync('styles/main.css', 'utf8');

  assert.match(app, /km-actionable\.mjs/);
  assert.match(app, /renderActionableToolkit/);
  assert.match(app, /computeChecklistProgress/);
  assert.match(app, /recordArticleFeedback/);

  assert.match(css, /\.km-actionable-bar/);
  assert.match(css, /\.km-checklist-item/);
  assert.match(css, /\.km-feedback-bar/);
});
