import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  normalizeUserRole,
  getRoleCapabilities,
  buildNotification,
  countUnreadNotifications,
  validateIssueReport,
} from '../src/km-community-workflow.mjs';

test('normalizeUserRole and getRoleCapabilities separate reader, contributor, and admin', () => {
  assert.equal(normalizeUserRole('ADMIN'), 'admin');
  assert.equal(normalizeUserRole('contributor'), 'contributor');
  assert.equal(normalizeUserRole('guest'), 'guest');
  assert.equal(normalizeUserRole(''), 'guest');

  const reader = getRoleCapabilities('reader');
  assert.equal(reader.canComment, true);
  assert.equal(reader.canSubmitDraft, false);
  assert.equal(reader.canModerate, false);
  assert.equal(reader.canAccessAdminConsole, false);
  assert.equal(reader.canCreateCards, false);

  const contrib = getRoleCapabilities('contributor');
  const admin = getRoleCapabilities('admin');
  for (const flag of ['canComment', 'canPublishDirectly', 'canSubmitDraft', 'canAnswerOfficial', 'canModerate', 'canAccessAdminConsole', 'canCreateCards']) {
    assert.equal(contrib[flag], true, `contributor.${flag}`);
    assert.equal(admin[flag], true, `admin.${flag}`);
    assert.equal(contrib[flag], admin[flag], `contributor and admin equal on ${flag}`);
  }
});

test('buildNotification and countUnreadNotifications track unread alerts accurately', () => {
  const n1 = buildNotification({ id: 'n1', type: 'qa_reply', title: 'มีคำตอบใหม่', targetView: 'km-qa' });
  const n2 = buildNotification({ id: 'n2', type: 'article_approved', title: 'อนุมัติแล้ว', read: true });
  assert.equal(countUnreadNotifications([n1, n2]), 1);
  assert.equal(n1.targetView, 'km-qa');
});

test('validateIssueReport validates broken_link and doc_request payloads', () => {
  const bad = validateIssueReport({ kind: 'doc_request', targetTitle: 'ab' });
  assert.equal(bad.ok, false);

  const okLink = validateIssueReport({ kind: 'broken_link', targetTitle: 'ระเบียบรังวัด 2535' });
  assert.equal(okLink.ok, true);
  assert.equal(okLink.payload.kind, 'broken_link');
  assert.equal(okLink.payload.status, 'open');

  const okReq = validateIssueReport({ kind: 'doc_request', targetTitle: 'หนังสือเวียนโอนที่ดิน ส.ป.ก.' });
  assert.equal(okReq.ok, true);
  assert.equal(okReq.payload.kind, 'doc_request');
});

test('Phase M wires notification bell, 1-click issue report button, and workflow CSS', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const app = fs.readFileSync('src/app.mjs', 'utf8');
  const css = fs.readFileSync('styles/main.css', 'utf8');

  assert.match(html, /id="topbarNotifBtn"/);
  assert.match(html, /id="topbarNotifPopover"/);
  assert.match(html, /id="readerReportIssueBtn"/);

  assert.match(app, /km-community-workflow\.mjs/);
  assert.match(app, /renderNotificationsPopover/);
  assert.match(app, /validateIssueReport/);

  assert.match(css, /\.topbar-notif-badge/);
  assert.match(css, /\.km-notif-item/);
});
