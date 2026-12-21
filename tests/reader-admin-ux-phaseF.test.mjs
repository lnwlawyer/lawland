import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readAppScript, readAppStyles } from './helpers/app-source.mjs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const adminUi = readFileSync(new URL('../src/admin-ui.mjs', import.meta.url), 'utf8');
const adminCss = readFileSync(new URL('../styles/admin.css', import.meta.url), 'utf8');

test('Phase F adds Focus reading mode, citation copy button, and topbar quick font stepper', () => {
  const appJs = readAppScript();
  const css = readAppStyles();

  assert.ok(html.includes('id="readerFullscreenBtn"'));
  assert.ok(html.includes('id="readerCopyCitationBtn"'));
  assert.ok(html.includes('id="quickFontSmallBtn"'));
  assert.ok(html.includes('id="quickFontLargeBtn"'));

  assert.ok(appJs.includes('document-viewer--expanded'));
  assert.ok(appJs.includes('readerCopyCitationBtn'));
  assert.ok(appJs.includes('--lawland-user-font-scale'));

  assert.ok(css.includes('.document-viewer--expanded'));
  assert.ok(css.includes('.topbar-font-row'));
});

test('Phase F adds unified Admin quick theme toggle, sticky topbar, and Ctrl+S save shortcut', () => {
  assert.ok(adminUi.includes('adminQuickThemeBtn'));
  assert.ok(adminUi.includes('requestSubmit'));
  assert.ok(adminCss.includes('.admin-theme-toggle'));
  assert.ok(adminCss.includes('position: sticky;'));
});
