import test from 'node:test';
import assert from 'node:assert/strict';
import { readAppScript, readAppStyles } from './helpers/app-source.mjs';
import {
  buildTopTagChips,
  exportReaderWorkspaceMarkdown,
  exportReaderWorkspaceJson,
  parseImportedWorkspaceJson,
  nextListFocusIndex,
} from '../src/km-ergonomics.mjs';

test('buildTopTagChips extracts and ranks popular tags from published documents', () => {
  const chips = buildTopTagChips([
    { status: 'published', tags: ['มรดก', 'โฉนด'] },
    { status: 'published', tags: ['มรดก', 'จำนอง'] },
    { status: 'draft', tags: ['ร่างลับ'] },
  ]);
  assert.equal(chips[0].tag, 'มรดก');
  assert.equal(chips[0].count, 2);
  assert.ok(!chips.some((c) => c.tag === 'ร่างลับ'));
});

test('exportReaderWorkspaceMarkdown and JSON backup round-trip safely', () => {
  const sample = {
    recent: [{ name: 'พ.ร.บ.ที่ดิน', url: 'https://example.com/1.pdf' }],
    later: [{ name: 'หนังสือเวียนโอนมรดก', url: 'https://example.com/2.pdf' }],
    notes: { 'https://example.com/2.pdf': 'ตรวจคำสั่งศาลตั้งผู้จัดการมรดก' },
  };
  const md = exportReaderWorkspaceMarkdown(sample);
  assert.ok(md.includes('หนังสือเวียนโอนมรดก'));
  assert.ok(md.includes('ตรวจคำสั่งศาลตั้งผู้จัดการมรดก'));

  const json = exportReaderWorkspaceJson(sample);
  const parsed = parseImportedWorkspaceJson(json);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.state.later.length, 1);
  assert.equal(parsed.state.notes['https://example.com/2.pdf'], 'ตรวจคำสั่งศาลตั้งผู้จัดการมรดก');

  const invalid = parseImportedWorkspaceJson('{not-json');
  assert.equal(invalid.ok, false);
});

test('nextListFocusIndex wraps cleanly on ArrowDown, ArrowUp, Home, and End', () => {
  assert.equal(nextListFocusIndex(-1, 'ArrowDown', 3), 0);
  assert.equal(nextListFocusIndex(2, 'ArrowDown', 3), 0);
  assert.equal(nextListFocusIndex(0, 'ArrowUp', 3), 2);
  assert.equal(nextListFocusIndex(1, 'Home', 3), 0);
  assert.equal(nextListFocusIndex(1, 'End', 3), 2);
});

test('Phase G wires popular tag chips, notes export/import, and Command Palette arrow navigation', () => {
  const appJs = readAppScript();
  const css = readAppStyles();

  assert.ok(appJs.includes("from './km-ergonomics.mjs'"));
  assert.ok(appJs.includes('id="kmPopularTagChips"'));
  assert.ok(appJs.includes('id="exportNotesMdBtn"'));
  assert.ok(appJs.includes('id="exportWorkspaceJsonBtn"'));
  assert.ok(appJs.includes('nextListFocusIndex'));
  assert.ok(css.includes('.km-tag-chips'));
  assert.ok(css.includes('.km-command-item.is-focused'));
});
