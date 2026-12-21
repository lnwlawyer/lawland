import { readAppSource } from './helpers/app-source.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readAppSource();
test('API response is checked for success and array data',()=>{
 assert.ok(html.includes("result.success !== true"));
 assert.ok(html.includes("!Array.isArray(result.data)"));
});
test('menu structure validates input arrays',()=>{
 assert.ok(html.includes("!Array.isArray(mainMenus) || !Array.isArray(allSubMenus)"));
});
test('document lists require validated array payload',()=>{
 assert.ok(html.includes("!Array.isArray(result.data)"));
 assert.ok(html.includes("docs.forEach(doc =>"));
});
