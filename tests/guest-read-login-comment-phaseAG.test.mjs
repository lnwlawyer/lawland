import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readAppScript, readAppStyles } from './helpers/app-source.mjs';
import { normalizeUserRole, getRoleCapabilities } from '../src/km-community-workflow.mjs';

const rules = readFileSync(new URL('../firestore/lawland.rules', import.meta.url), 'utf8');

test('Phase AG: guest role has read-only access and requires login to comment or sync cloud workspace', () => {
  assert.equal(normalizeUserRole('guest'), 'guest');
  assert.equal(normalizeUserRole('unknown-role'), 'guest');

  const guest = getRoleCapabilities('guest');
  assert.equal(guest.canRead, true);
  assert.equal(guest.canComment, false);
  assert.equal(guest.requiresLoginToComment, true);
  assert.equal(guest.canSyncCloudWorkspace, false);
  assert.equal(guest.canAccessAdminConsole, false);

  const reader = getRoleCapabilities('reader');
  assert.equal(reader.canRead, true);
  assert.equal(reader.canComment, true);
  assert.equal(reader.requiresLoginToComment, false);
  assert.equal(reader.canSyncCloudWorkspace, true);
});

test('Phase AG: Firestore rules allow guests to read published content/comments/Q&A while requiring auth to comment', () => {
  assert.match(rules, /match \/comments\/\{commentId\} \{\s*allow get,list: if true;/);
  assert.match(rules, /allow create: if request\.auth != null && validArticleComment\(\)/);
  assert.match(rules, /match \/legalQuestions\/\{questionId\} \{\s*allow get,list: if true;/);
});

test('Phase AG: app.mjs renders guest login prompt in comments section instead of open submit form', () => {
  const appJs = readAppScript();
  const css = readAppStyles();

  assert.ok(appJs.includes('km-guest-comment-gate'));
  assert.ok(appJs.includes('km-guest-login-btn'));
  assert.ok(appJs.includes('เข้าสู่ระบบด้วย Google เพื่อแสดงความคิดเห็น'));
  assert.ok(css.includes('.km-guest-comment-gate'));
});
