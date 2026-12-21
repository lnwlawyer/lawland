import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('Phase AP: all modals and dialogs align close buttons consistently at top-right', () => {
    const css = fs.readFileSync(new URL('../styles/main.css', import.meta.url), 'utf8');
    assert.match(css, /\.modal-header,[\s\S]*?\.modal-head,[\s\S]*?\.km-modal-head\s*\{[\s\S]*?display:\s*flex;[\s\S]*?justify-content:\s*space-between;/);
    assert.match(css, /#documentViewerClose,[\s\S]*?#kmCommandClose\s*\{[\s\S]*?flex-shrink:\s*0;[\s\S]*?white-space:\s*nowrap;/);
    assert.match(css, /\.document-viewer-actions\s*\{[\s\S]*?margin-left:\s*auto;/);
});
