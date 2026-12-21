import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('Phase AC: Admin Console has distinct deep-slate identity separated from User Portal', () => {
  const adminCss = readFileSync('styles/admin.css', 'utf8');
  const adminUi = readFileSync('src/admin-ui.mjs', 'utf8');
  const mainCss = readFileSync('styles/main.css', 'utf8');
  const appSrc = readFileSync('src/app.mjs', 'utf8');
  assert.ok(adminCss.includes('.admin-console-banner'));
  assert.ok(adminUi.includes('mountAdminConsoleBanner'));
  assert.ok(mainCss.includes('body[data-workspace="admin"]'));
  assert.ok(appSrc.includes('document.body.dataset.workspace'));
});
