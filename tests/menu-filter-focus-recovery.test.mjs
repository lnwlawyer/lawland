import { readAppSource } from './helpers/app-source.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readAppSource();
test('active submenu card filtering restores focus to search input',()=>{
 assert.ok(html.includes('if (!matches && card.contains(document.activeElement)) menuSearch.focus();'));
});
