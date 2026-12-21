import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('Phase AB: sidebar defines clear menu sections and standardized sizing tokens', () => {
  const appSrc = readFileSync('src/app.mjs', 'utf8');
  const css = readFileSync('styles/main.css', 'utf8');
  assert.ok(appSrc.includes('nav-section-label'));
  assert.ok(css.includes('--lawland-nav-item-height: 40px;'));
  assert.ok(css.includes('--lawland-tab-height: 38px;'));
  assert.ok(css.includes('--lawland-control-height: 42px;'));
});
