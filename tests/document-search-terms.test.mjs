import { readAppSource } from './helpers/app-source.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readAppSource();
test('documentSearch uses shared multi-term predicate',()=>{
 assert.ok(html.includes('function matchesSearchTerms(source, query)'));
 assert.ok(html.includes('matchesSearchTerms(item.dataset.documentSearch, query)'));
});
