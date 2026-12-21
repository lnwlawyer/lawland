import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync('styles/main.css', 'utf8');
const html = readFileSync('index.html', 'utf8');
const appJs = readFileSync('src/app.mjs', 'utf8');

test('Phase X: root html scales globally with --lawland-user-font-scale (no broken container-only scaling)', () => {
  assert.ok(css.includes('html { font-size: calc(16px * var(--lawland-user-font-scale, 1)); }'));
  assert.ok(!css.includes('#mainContentDisplay { font-size: calc(1rem * var(--lawland-user-font-scale, 1)); }'));
  assert.ok(css.includes('font-size: max(16px, 1rem);'), 'search inputs scale with root rem while keeping 16px iOS floor');
});

test('Phase X: supports 6 font size levels (85% to 140%) with slider and stepper controls', () => {
  for (const key of ['xs', 'small', 'normal', 'large', 'xl', 'xxl']) {
    assert.ok(appJs.includes(`key: '${key}'`), `missing level ${key}`);
    assert.ok(appJs.includes(`value="${key}"`), `missing settings option ${key}`);
  }
  assert.ok(html.includes('id="quickFontSlider"'));
  assert.ok(html.includes('id="quickFontLabel"'));
  assert.ok(html.includes('data-quick-font-step="-1"'));
  assert.ok(html.includes('data-quick-font-step="1"'));
});
