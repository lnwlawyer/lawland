import { readAppSource } from './helpers/app-source.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readAppSource();
test('hidden filter items override flex layout',()=>{
 assert.match(html,/\.menu-card\[hidden\],\s*#documentList \.document-item\[hidden\]\s*\{\s*display:\s*none\s*!important/);
});
