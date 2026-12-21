import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  DEFAULT_LEARNING_PATHS,
  DEFAULT_CASE_SCENARIOS,
  DEFAULT_MISCONCEPTIONS,
  DEFAULT_COMPARATIVE_GLOSSARY,
  computeLearningPathProgress,
  updateSpacedReviewState,
  summarizeSpacedReview,
  filterGlossaryEntries,
} from '../src/km-learning-hub.mjs';

test('Phase AA: computeLearningPathProgress calculates completed lessons and percent accurately', () => {
  const p = DEFAULT_LEARNING_PATHS[0];
  const prog = computeLearningPathProgress(p, [p.lessons[0].id, p.lessons[1].id]);
  assert.equal(prog.completed, 2);
  assert.equal(prog.total, p.lessons.length);
  assert.equal(prog.percent, Math.round((2 / p.lessons.length) * 100));
});

test('Phase AA: spaced review helpers track mastered and needs_review counts cleanly', () => {
  let state = {};
  state = updateSpacedReviewState(state, 'c1', 'mastered');
  state = updateSpacedReviewState(state, 'c2', 'needs_review');
  const summary = summarizeSpacedReview(['c1', 'c2', 'c3'], state);
  assert.deepEqual(summary, { total: 3, mastered: 1, needsReview: 1, unseen: 1 });
});

test('Phase AA: filterGlossaryEntries matches Thai legal terms accurately', () => {
  const hits = filterGlossaryEntries(DEFAULT_COMPARATIVE_GLOSSARY, 'ภาระจำยอม');
  assert.equal(hits.length, 1);
  assert.match(hits[0].title, /ภาระจำยอม/);
});

test('Phase AA: app.mjs and main.css wire Learning Hub, Case Scenarios, Misconceptions, and Glossary', () => {
  const appSrc = readFileSync('src/app.mjs', 'utf8');
  const css = readFileSync('styles/main.css', 'utf8');
  assert.ok(appSrc.includes('data-content-id="km-learning"'));
  assert.ok(appSrc.includes('renderLearningHub'));
  assert.ok(DEFAULT_CASE_SCENARIOS.length >= 3);
  assert.ok(Object.keys(DEFAULT_MISCONCEPTIONS).length >= 3);
  assert.ok(css.includes('.km-learning-tabs'));
  assert.ok(css.includes('.km-misconception-box'));
});
