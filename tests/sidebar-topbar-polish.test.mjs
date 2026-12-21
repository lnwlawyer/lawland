import test from 'node:test';
import assert from 'node:assert/strict';
import { readIndexHtml, readAppStyles, readAppScript } from './helpers/app-source.mjs';

test('sidebar uses responsive viewport sizing and supports desktop collapse toggle', () => {
  const html = readIndexHtml();
  const css = readAppStyles();
  const js = readAppScript();
  assert.ok(html.includes('id="sidebarCollapseBtn"'));
  assert.ok(css.includes('clamp(210px, 21vw, 256px)'));
  assert.ok(css.includes('.sidebar.collapsed'));
  assert.ok(js.includes('lawland_sidebar_collapsed'));
});

test('modern topbar consolidates theme, settings, user info, and logout inside a single settings menu', () => {
  const html = readIndexHtml();
  const css = readAppStyles();
  const js = readAppScript();
  assert.ok(html.includes('id="topbarMenuBtn"'));
  assert.ok(html.includes('id="topbarMenuPopover"'));
  assert.ok(html.includes('id="quickThemeToggleBtn"'));
  assert.ok(html.includes('id="quickSettingsBtn"'));
  assert.ok(css.includes('.topbar-popover'));
  assert.ok(js.includes('topbarMenuBtn'));
  assert.ok(js.includes('topbarMenuPopover'));
});
