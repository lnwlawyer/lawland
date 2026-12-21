import test from 'node:test';
import assert from 'node:assert/strict';
import { readAppScript, readAppStyles } from './helpers/app-source.mjs';

test('Phase AJ: Personal workspace auto-syncs silently in background and hides manual sync/export clutter', () => {
  const appJs = readAppScript();
  const css = readAppStyles();

  assert.ok(appJs.includes('function scheduleAutoWorkspaceSync()'));
  assert.ok(appJs.includes('skipAutoSync'));
  assert.ok(appJs.includes('บันทึกและซิงก์อัตโนมัติกับบัญชี Google แล้ว'));
  assert.match(css, /\.km-workspace-privacy,\s*#syncWorkspaceBtn,\s*#exportNotesMdBtn,\s*#exportWorkspaceJsonBtn,\s*\.km-import-label\s*\{\s*display:\s*none;\s*\}/);
});
