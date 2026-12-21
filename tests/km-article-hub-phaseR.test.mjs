import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
    ARTICLE_HUB_MODES,
    ARTICLE_READER_TABS,
    normalizeArticleHubMode,
    normalizeArticleReaderTab,
    buildArticleSummaryMeta,
} from '../src/km-article-hub.mjs';

test('Phase R: normalizeArticleHubMode defaults cleanly to articles and accepts toolkit', () => {
    assert.equal(normalizeArticleHubMode('toolkit'), ARTICLE_HUB_MODES.TOOLKIT);
    assert.equal(normalizeArticleHubMode('articles'), ARTICLE_HUB_MODES.ARTICLES);
    assert.equal(normalizeArticleHubMode('unknown'), ARTICLE_HUB_MODES.ARTICLES);
});

test('Phase R: normalizeArticleReaderTab validates content, meta, and comments tabs', () => {
    assert.equal(normalizeArticleReaderTab('meta'), ARTICLE_READER_TABS.META);
    assert.equal(normalizeArticleReaderTab('comments'), ARTICLE_READER_TABS.COMMENTS);
    assert.equal(normalizeArticleReaderTab('anything-else'), ARTICLE_READER_TABS.CONTENT);
});

test('Phase R: buildArticleSummaryMeta calculates reading minutes and summary fallback', () => {
    const meta = buildArticleSummaryMeta({
        body: '## หัวข้อ\n' + 'คำ '.repeat(200),
        amendments: [{ year: '2567' }],
        history: [{ version: '1.0' }],
    }, 3);
    assert.equal(meta.readMinutes >= 2, true);
    assert.equal(meta.commentCount, 3);
    assert.equal(meta.hasTimeline, true);
    assert.equal(meta.hasHistory, true);
    assert.ok(meta.summary.length > 0);
});

test('Phase R: app.mjs and main.css wire the 2-mode article hub segmented bar', () => {
    const appSrc = fs.readFileSync(new URL('../src/app.mjs', import.meta.url), 'utf8');
    const cssSrc = fs.readFileSync(new URL('../styles/main.css', import.meta.url), 'utf8');
    assert.match(appSrc, /km-article-hub\.mjs/);
    assert.match(appSrc, /kmArticleHubTabs/);
    assert.match(cssSrc, /\.km-hub-segmented/);
});

import { DEFAULT_STUDY_TOPICS, resolveStudyTopicBundle } from '../src/km-article-hub.mjs';

test('Phase S: resolveStudyTopicBundle pairs exactly one quick card, checklist, and decision tree per topic', () => {
    const bundle = resolveStudyTopicBundle('topic-sbt', {
        quickCards: [{ id: 'qc-1' }, { id: 'qc-2' }, { id: 'qc-3' }],
        checklists: [{ id: 'chk-inheritance' }, { id: 'chk-mortgage' }],
        collections: [{ id: 'col-inheritance' }, { id: 'col-mortgage' }],
        decisionTrees: [{ id: 'dt-sbt' }, { id: 'dt-inherit' }],
    });
    assert.equal(DEFAULT_STUDY_TOPICS.length, 3);
    assert.equal(bundle.topic.id, 'topic-sbt');
    assert.equal(bundle.quickCard.id, 'qc-2');
    assert.equal(bundle.checklist.id, 'chk-mortgage');
    assert.equal(bundle.decisionTree.id, 'dt-sbt');
});

test('Phase T: left sidebar separates km-quickcards (การ์ดสรุป) from km-articles (บทความ · ฎีกา)', () => {
    const appSrc = fs.readFileSync(new URL('../src/app.mjs', import.meta.url), 'utf8');
    assert.match(appSrc, /data-content-id="km-quickcards"/);
    assert.match(appSrc, /การ์ดสรุป/);
    assert.match(appSrc, /kmQuickCardsHost/);
});
