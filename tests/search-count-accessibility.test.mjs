import { readAppSource } from './helpers/app-source.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readAppSource();
test('search inputs reference their live result count status',()=>{
 assert.ok(html.includes('aria-controls="subMenuGrid" aria-describedby="menuCount"'));
 assert.ok(html.includes('aria-controls="documentList" aria-describedby="documentCount"'));
});
