import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const adminCss = readFileSync(new URL('../styles/admin.css', import.meta.url), 'utf8');
const adminUiJs = readFileSync(new URL('../src/admin-ui.mjs', import.meta.url), 'utf8');
const adminDocs = readFileSync(new URL('../admin-documents.html', import.meta.url), 'utf8');
const adminMenus = readFileSync(new URL('../admin-menus.html', import.meta.url), 'utf8');

test('Phase 3 shared admin stylesheet supports Lawland theme tokens, dark mode, and toast feedback', () => {
  assert.ok(adminCss.includes('--admin-primary: #059669'));
  assert.ok(adminCss.includes(':root[data-theme="dark"]'));
  assert.ok(adminCss.includes('min-height: 44px'));
  assert.ok(adminCss.includes('.admin-toast'));
});

test('Phase 3 admin pages load shared stylesheet, Sarabun font, topbar nav, and theme/toast module', () => {
  for (const page of [adminDocs, adminMenus]) {
    assert.ok(page.includes('<link rel="stylesheet" href="./styles/admin.css">'));
    assert.ok(page.includes('family=Sarabun'));
    assert.ok(page.includes('class="admin-topbar"'));
    assert.ok(page.includes('<script type="module" src="./src/admin-ui.mjs"></script>'));
  }
});

test('Phase 3 admin UI module syncs saved theme and observes status updates for toast feedback', () => {
  assert.ok(adminUiJs.includes("localStorage.getItem('document_system_theme')"));
  assert.ok(adminUiJs.includes('MutationObserver'));
  assert.ok(adminUiJs.includes('admin-toast'));
});
