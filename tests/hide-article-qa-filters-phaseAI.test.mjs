import test from 'node:test';
import assert from 'node:assert/strict';
import { readAppStyles } from './helpers/app-source.mjs';

test('Phase AI: hides article kind filter and Q&A status filter dropdowns', () => {
  const css = readAppStyles();
  assert.match(css, /#kmArticleKindFilter,\s*#qaStatusFilter\s*\{\s*display:\s*none;\s*\}/);
});
