import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readIndexHtml, readAppStyles } from './helpers/app-source.mjs';

const adminCss = readFileSync(new URL('../styles/admin.css', import.meta.url), 'utf8');
const adminDocs = readFileSync(new URL('../admin-documents.html', import.meta.url), 'utf8');
const adminMenus = readFileSync(new URL('../admin-menus.html', import.meta.url), 'utf8');
const manifest = JSON.parse(readFileSync(new URL('../manifest.json', import.meta.url), 'utf8'));

test('Phase 4 adds preconnect and modulepreload hints across main and admin pages', () => {
  const html = readIndexHtml();
  assert.ok(html.includes('rel="preconnect" href="https://fonts.googleapis.com"'));
  assert.ok(html.includes('rel="modulepreload" href="./src/app.mjs"'));
  assert.ok(html.includes('rel="modulepreload" href="./menu-catalog.mjs"'));
  for (const page of [adminDocs, adminMenus]) {
    assert.ok(page.includes('rel="preconnect" href="https://www.gstatic.com"'));
    assert.ok(page.includes('rel="modulepreload" href="./src/admin-ui.mjs"'));
  }
});

test('Phase 4 adds keyboard skip-link and native color-scheme support for dark mode', () => {
  const html = readIndexHtml();
  const css = readAppStyles();
  assert.ok(html.includes('class="skip-link"'));
  assert.ok(css.includes('.skip-link:focus'));
  assert.ok(css.includes('color-scheme: dark;'));
  assert.ok(adminCss.includes('color-scheme: dark;'));
});

test('Phase 4 manifest declares Thai locale metadata while preserving relative PWA paths', () => {
  assert.equal(manifest.lang, 'th');
  assert.equal(manifest.dir, 'ltr');
  assert.equal(manifest.start_url, './index.html');
  assert.equal(manifest.scope, './');
});
