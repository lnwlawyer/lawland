import { readAppSource } from './helpers/app-source.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readAppSource();
test('clear search button resets text, filtering and focus',()=>{
 for(const part of ['id="clearDocumentSearch"',"document.getElementById('clearDocumentSearch')","documentSearch.value = ''","documentSearch.dispatchEvent(new Event('input'))","documentSearch.focus()"])assert.ok(html.includes(part),part);
});
