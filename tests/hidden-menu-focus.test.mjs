import { readAppSource } from './helpers/app-source.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readAppSource();
test('filtered submenu cards leave keyboard tab order',()=>{
 assert.match(html,/card\.hidden = !matches;\s*card\.tabIndex = matches \? 0 : -1;/);
});
