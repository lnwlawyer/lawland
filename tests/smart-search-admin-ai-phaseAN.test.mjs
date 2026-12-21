import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('Phase AN: renames AI assistant to ค้นหาอัจฉริยะ and restricts external AI API strictly to verified Admin', () => {
  const app = fs.readFileSync('src/app.mjs', 'utf8');
  const nav = fs.readFileSync('src/ux-navigation.mjs', 'utf8');

  assert.match(app, /data-content-id="km-assistant">ค้นหาอัจฉริยะ<\/a>/);
  assert.match(app, /contentId === 'km-assistant' \? 'ค้นหาอัจฉริยะ'/);
  assert.match(nav, /'km-assistant':\s*'ค้นหาอัจฉริยะ'/);
  assert.match(app, /if \(verifiedAdmin && endpoint && matches\.length > 0 && auth\?\.currentUser\)/);
  assert.match(app, /adminToken\?\.claims\?\.admin === true/);
  assert.match(app, /'Authorization':\s*'Bearer ' \+ adminToken\.token/);
});
