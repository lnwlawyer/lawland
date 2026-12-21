import test from 'node:test';
import assert from 'node:assert/strict';
import { readAppStyles } from './helpers/app-source.mjs';

test('Phase AH: Home page uses a single full-width document search bar and hides category filter box', () => {
  const css = readAppStyles();
  assert.match(css, /\.home-search-pair\s*\{\s*grid-template-columns:\s*1fr;\s*\}/);
  assert.match(css, /\.home-search-pair\s+\.home-category-search\s*\{\s*display:\s*none;\s*\}/);
});
