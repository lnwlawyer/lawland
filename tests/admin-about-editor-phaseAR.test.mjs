import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('Phase AR: Admin can edit About page (publicContent/about) from both About view and Admin Content Manager', () => {
    const app = fs.readFileSync(new URL('../src/app.mjs', import.meta.url), 'utf8');
    assert.match(app, /id="editAboutMenu"/);
    assert.match(app, /id="adminAboutEditorDetails"/);
    assert.match(app, /id="adminQuickAboutForm"/);
    assert.match(app, /await publishAbout\(data, statusEl, saveBtn\)/);
});
