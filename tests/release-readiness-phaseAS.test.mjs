import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('Phase AS: Release readiness — KM Land manifest, Firestore rules coverage, and deploy guide', () => {
    const manifest = JSON.parse(fs.readFileSync(new URL('../manifest.json', import.meta.url), 'utf8'));
    assert.equal(manifest.name, 'KM Land');
    assert.equal(manifest.short_name, 'KM Land');

    const rules = fs.readFileSync(new URL('../firestore/lawland.rules', import.meta.url), 'utf8');
    for (const col of ['publicContent', 'menuOverrides', 'managedDocuments', 'userWorkspaces', 'knowledgeArticles', 'kmSearchTelemetry', 'legalQuestions']) {
        assert.ok(rules.includes(`match /${col}/`), `Missing Firestore rule for ${col}`);
    }

    const guide = fs.readFileSync(new URL('../DEPLOY-GUIDE.md', import.meta.url), 'utf8');
    assert.match(guide, /land-law-ea2bb/);
    assert.match(guide, /firestore:rules/);
    assert.match(guide, /set-admin-claim\.mjs/);
});
