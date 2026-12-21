import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('Phase Z: hides hashtag chips on list cards while preserving search index tags', () => {
  const css = readFileSync('styles/main.css', 'utf8');
  assert.ok(css.includes('Phase Z: Hide #hashtag index chips on list cards'));
  assert.ok(css.includes('.km-article-tags,'));
  assert.ok(css.includes('.km-tag-pill,'));
  assert.ok(css.includes('.tag-chip {'));
});
