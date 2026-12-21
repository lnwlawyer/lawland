import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('Phase AO: app brand header uses KM Land instead of ระบบเอกสาร', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  assert.ok(html.includes('>KM Land</span>'));
  assert.ok(!html.includes('>ระบบเอกสาร</span>'));
});
