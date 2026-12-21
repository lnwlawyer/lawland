import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readIndexHtml, readAppStyles, readAppScript } from './helpers/app-source.mjs';

test('index.html delegates styles and application script to external files', () => {
  const html = readIndexHtml();
  assert.ok(html.includes('<link rel="stylesheet" href="./styles/main.css">'));
  assert.ok(html.includes('<script type="module" src="./src/app.mjs"></script>'));
  assert.doesNotMatch(html, /<style[\s>]/i);
  assert.ok(html.split('\n').length < 200, 'index.html should stay concise after modularization');
});

test('extracted stylesheet and ES module script exist and preserve menu catalog import', () => {
  const css = readAppStyles();
  const js = readAppScript();
  assert.ok(css.includes(':root {'));
  assert.ok(js.includes("import {mergeMenuCatalog} from '../menu-catalog.mjs';"));
});

test('README.md documents project structure and test commands', () => {
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  assert.ok(readme.includes('styles/main.css'));
  assert.ok(readme.includes('src/app.mjs'));
  assert.ok(readme.includes('npm test'));
  assert.ok(readme.includes('npm run test:rules'));
});
