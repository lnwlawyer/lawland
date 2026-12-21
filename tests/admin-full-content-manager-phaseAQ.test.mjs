import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('Phase AQ: Admin content manager supports Drive preview before save, edit/delete docs, and submenu reorder', () => {
    const app = fs.readFileSync(new URL('../src/app.mjs', import.meta.url), 'utf8');
    const css = fs.readFileSync(new URL('../styles/main.css', import.meta.url), 'utf8');

    // Preview before save using documentEmbedUrl
    assert.match(app, /id="adminQuickDocPreviewBtn"/);
    assert.match(app, /id="adminQuickDocPreviewFrame"/);
    assert.match(app, /const embedUrl = documentEmbedUrl\(safeUrl\)/);

    // Edit & Delete existing managedDocuments respecting Firestore version & trashed->delete rules
    assert.match(app, /id="adminQuickDocEditId"/);
    assert.match(app, /id="adminManageDocsDetails"/);
    assert.match(app, /updateDoc\(doc\(contentDb, 'managedDocuments', editId\), payload\)/);
    assert.match(app, /status:\s*'trashed'/);
    assert.match(app, /await deleteDoc\(ref\)/);

    // Submenu reorder manager saved to menuOverrides
    assert.match(app, /id="adminSubmenuOrderDetails"/);
    assert.match(app, /id="adminSaveSubmenuOrderBtn"/);
    assert.match(app, /doc\(contentDb, 'menuOverrides', item\.subMenuId\)/);

    // Phase AQ CSS present
    assert.match(css, /\.admin-qp-preview-frame/);
    assert.match(css, /\.admin-qp-doc-row/);
});
