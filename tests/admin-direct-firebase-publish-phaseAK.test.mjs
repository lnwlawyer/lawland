import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('Phase AK: in-app admin direct Firebase content publisher is wired in app.mjs and main.css', () => {
  const appSrc = fs.readFileSync('src/app.mjs', 'utf8');
  const cssSrc = fs.readFileSync('styles/main.css', 'utf8');

  assert.match(appSrc, /function buildAdminMenuTargetOptions\(\)/);
  assert.match(appSrc, /function renderAdminWorkspace\(\)/);
  assert.match(appSrc, /id="adminQuickDocForm"/);
  assert.match(appSrc, /id="adminQuickDocCategory"/);
  assert.match(appSrc, /addDoc\(collection\(contentDb,\s*'managedDocuments'\),\s*payload\)/);
  assert.match(appSrc, /version:\s*1/);
  assert.match(appSrc, /updatedBy:\s*user\.uid/);
  assert.match(appSrc, /updatedAt:\s*serverTimestamp\(\)/);
  assert.match(appSrc, /token\.claims\.admin\s*!==\s*true/);
  assert.match(appSrc, /renderAdminWorkspace\(\);/);

  assert.match(cssSrc, /\.admin-quick-publish-card\s*\{/);
  assert.match(cssSrc, /\.admin-quick-publish-form\s*\{/);
});
