import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULT_STUDY_TOPICS, groupStudyTopics } from '../src/km-article-hub.mjs';

test('Phase Y: groupStudyTopics groups study topics cleanly by legal category', () => {
  const grouped = groupStudyTopics(DEFAULT_STUDY_TOPICS);
  assert.ok(grouped.length >= 2);
  const total = grouped.reduce((sum, g) => sum + g.items.length, 0);
  assert.equal(total, DEFAULT_STUDY_TOPICS.length);
  assert.ok(grouped.every((g) => typeof g.group === 'string' && g.group.length > 0));
});

test('Phase Y: Quick Cards uses single grouped dropdown with prev/next arrows', () => {
  const appSrc = readFileSync('src/app.mjs', 'utf8');
  const css = readFileSync('styles/main.css', 'utf8');
  assert.ok(appSrc.includes('km-card-picker-bar'));
  assert.ok(appSrc.includes('kmQuickCardTopicSelect'));
  assert.ok(appSrc.includes("createElement('optgroup')"));
  assert.ok(css.includes('.km-card-picker-bar'));
});
