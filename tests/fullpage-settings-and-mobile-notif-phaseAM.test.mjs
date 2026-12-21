import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('Phase AM: topbar settings opens full-page settings view and notification popover is mobile-safe', () => {
  const app = fs.readFileSync('src/app.mjs', 'utf8');
  const css = fs.readFileSync('styles/main.css', 'utf8');

  assert.match(app, /menuBtn\.addEventListener\('click',\s*\(e\)\s*=>\s*\{[\s\S]*renderContent\('settings'\)/);
  assert.match(css, /\.topbar-notif-popover\s*\{[\s\S]*white-space:\s*normal/);
  assert.match(css, /@media \(max-width: 720px\)\s*\{[\s\S]*\.topbar-notif-popover\s*\{[\s\S]*position:\s*fixed/);
});
