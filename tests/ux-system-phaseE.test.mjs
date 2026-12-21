import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readAppScript, readAppStyles } from './helpers/app-source.mjs';
import {
  buildBreadcrumbs,
  searchCommandItems,
  resolveMobileNavTab,
} from '../src/ux-navigation.mjs';

test('buildBreadcrumbs resolves Thai labels across main menus, submenus, and special views', () => {
  const crumbs = buildBreadcrumbs(['home', 'm1', 's1'], {
    mainMenuData: [{ menuId: 'm1', menuTitle: 'กฎหมายที่ดิน' }],
    subMenuData: { m1: [{ subMenuId: 's1', subMenuTitle: 'โอนมรดก' }] },
  });
  assert.equal(crumbs.length, 3);
  assert.equal(crumbs[0].label, 'หน้าหลัก');
  assert.equal(crumbs[1].label, 'กฎหมายที่ดิน');
  assert.equal(crumbs[2].label, 'โอนมรดก');
  assert.equal(crumbs[2].isCurrent, true);
});

test('searchCommandItems filters KM shortcuts and legal categories by Thai multi-term query', () => {
  const res = searchCommandItems('มรดก', {
    mainMenus: [{ menuId: 'm1', menuTitle: 'ทะเบียนที่ดิน' }],
    subMenus: { m1: [{ subMenuId: 's1', subMenuTitle: 'การจดทะเบียนโอนมรดก' }] },
  });
  assert.equal(res.length, 1);
  assert.equal(res[0].id, 's1');

  const kmRes = searchCommandItems('ฎีกา');
  assert.ok(kmRes.some((item) => item.id === 'km-articles'));
});

test('resolveMobileNavTab maps views to the correct mobile bottom navigation tab', () => {
  assert.equal(resolveMobileNavTab('home'), 'home');
  assert.equal(resolveMobileNavTab('global-search'), 'global-search');
  assert.equal(resolveMobileNavTab('km-assistant'), 'km-articles');
  assert.equal(resolveMobileNavTab('reader-recent'), 'reader-later');
});

test('Phase E wires breadcrumbs, Ctrl+K Command Palette, offline banner, scroll-top, and mobile bottom nav', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const appJs = readAppScript();
  const css = readAppStyles();

  assert.ok(html.includes('id="kmBreadcrumb"'));
  assert.ok(html.includes('id="networkStatusBanner"'));
  assert.ok(html.includes('id="kmCommandPalette"'));
  assert.ok(html.includes('id="mobileBottomNav"'));
  assert.ok(html.includes('id="scrollTopBtn"'));
  assert.ok(html.includes('id="quickCommandPaletteBtn"'));

  assert.ok(appJs.includes("from './ux-navigation.mjs'"));
  assert.ok(appJs.includes('renderBreadcrumbs'));
  assert.ok(appJs.includes('openCommandPalette'));

  assert.ok(css.includes('.km-breadcrumb'));
  assert.ok(css.includes('.mobile-bottom-nav'));
  assert.ok(css.includes('.km-command-palette'));
  assert.ok(css.includes('.scroll-top-btn'));
});
