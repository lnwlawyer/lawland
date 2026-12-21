import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('Phase AL: displays only current user role badge and prevents mobile topbar overlap', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const app = fs.readFileSync('src/app.mjs', 'utf8');
  const css = fs.readFileSync('styles/main.css', 'utf8');

  assert.ok(html.split('\n').length < 200, 'index.html stays under 200 lines');
  assert.match(html, /id="userRoleBadge"/);
  assert.match(app, /const roleBadge = document\.getElementById\('userRoleBadge'\)/);
  assert.match(app, /verifiedAdmin \? '🛡️ ผู้ดูแลระบบ' : '📖 ผู้อ่าน'/);
  assert.match(css, /\.user-role-pill\s*\{/);
  assert.match(css, /\.content-topbar\s*\{[\s\S]*flex-wrap:\s*nowrap/);
  assert.match(css, /\.topbar-controls\s*\{[\s\S]*flex-shrink:\s*0/);
});
