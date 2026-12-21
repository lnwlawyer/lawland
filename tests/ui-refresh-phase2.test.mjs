import test from 'node:test';
import assert from 'node:assert/strict';
import { readIndexHtml, readAppStyles, readAppScript } from './helpers/app-source.mjs';

test('Phase 2 design tokens and full dark mode surface overrides are wired', () => {
  const css = readAppStyles();
  const js = readAppScript();
  assert.ok(css.includes(':root[data-theme="dark"]'));
  assert.ok(css.includes('--surface-bg:'));
  assert.ok(css.includes('--text-primary:'));
  assert.ok(js.includes('document.documentElement.dataset.theme = themeName;'));
});

test('Phase 2 removes broken Tailwind v3 utility classes and invalid CSS ring property', () => {
  const html = readIndexHtml();
  const css = readAppStyles();
  assert.ok(!html.includes('bg-emerald-100'));
  assert.ok(!html.includes('hover:bg-white/20'));
  assert.ok(!html.includes('absolute top-6 right-6'));
  assert.ok(html.includes('class="content-topbar"'));
  assert.ok(!/\bring\s*:/.test(css), 'Invalid CSS property ring: should not exist');
});

test('Phase 2 provides loading shimmer utility and flexible menu card height', () => {
  const css = readAppStyles();
  assert.ok(css.includes('@keyframes lawland-shimmer'));
  assert.ok(css.includes('.lawland-skeleton'));
  assert.ok(css.includes('min-height: 74px'));
});
