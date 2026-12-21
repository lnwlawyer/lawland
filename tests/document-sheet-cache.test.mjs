import { readAppSource } from './helpers/app-source.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readAppSource();
test('document fetch deduplication uses a sheet-level cache',()=>{
 assert.ok(html.includes('let loadedDocumentSheets = new Set();'));
 assert.ok(html.includes('!loadedDocumentSheets.has(docSheetName)'));
 assert.ok(html.includes('loadedDocumentSheets.add(sheetName)'));
});
test('sheet cache is cleared on logout and account switch',()=>{
 const resets=html.split('loadedDocumentSheets = new Set();').length-1;
 assert.ok(resets>=3,'initialization, logout and account switch');
});
