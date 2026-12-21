/**
 * Phase R: Clean Article Hub & Progressive Disclosure helpers.
 * Pure, dependency-free state helpers for the 2-mode article hub
 * ('articles' | 'toolkit') and 3-tab article detail reader ('content' | 'meta' | 'comments').
 */

import { QUICK_CARDS_100 } from './km-quickcards-100.mjs';

export const ARTICLE_HUB_MODES = Object.freeze({
    ARTICLES: 'articles',
    TOOLKIT: 'toolkit',
});

export const ARTICLE_READER_TABS = Object.freeze({
    CONTENT: 'content',
    META: 'meta',
    COMMENTS: 'comments',
});

export function normalizeArticleHubMode(mode) {
    return mode === ARTICLE_HUB_MODES.TOOLKIT
        ? ARTICLE_HUB_MODES.TOOLKIT
        : ARTICLE_HUB_MODES.ARTICLES;
}

export function normalizeArticleReaderTab(tab) {
    if (tab === ARTICLE_READER_TABS.META || tab === ARTICLE_READER_TABS.COMMENTS) {
        return tab;
    }
    return ARTICLE_READER_TABS.CONTENT;
}

export function buildArticleSummaryMeta(article, commentCount = 0) {
    const body = String(article?.body || '').trim();
    const words = body ? body.split(/\s+/).length : 0;
    const readMinutes = Math.max(1, Math.ceil(words / 160));
    const summary = String(article?.summary || '').trim()
        || body.replace(/^[#>*-\s]+/gm, '').slice(0, 110).trim();
    return {
        summary,
        readMinutes,
        commentCount: Math.max(0, Number(commentCount) || 0),
        hasTimeline: Array.isArray(article?.amendments) && article.amendments.length > 0,
        hasHistory: Array.isArray(article?.history) && article.history.length > 0,
    };
}

export const DEFAULT_STUDY_TOPICS = Object.freeze([
    {
        id: 'topic-inheritance',
        group: 'หมวด 1 · มรดก',
        label: '00 · โอนมรดกที่ดิน (มีคำสั่งศาล)',
        quickCardId: 'qc-3',
        checklistId: 'chk-inheritance',
        collectionId: 'col-inheritance',
        decisionId: 'dt-inherit',
    },
    {
        id: 'topic-sbt',
        group: 'หมวด 7 · กรณีอื่น ๆ',
        label: '00 · ภาษีธุรกิจเฉพาะ 3.3%',
        quickCardId: 'qc-2',
        checklistId: 'chk-mortgage',
        collectionId: 'col-mortgage',
        decisionId: 'dt-sbt',
    },
    {
        id: 'topic-adverse',
        group: 'หมวด 3 · เช่า / ได้มาโดยการครอบครอง',
        label: '00 · ครอบครองปรปักษ์ 10 ปี',
        quickCardId: 'qc-1',
        checklistId: 'chk-inheritance',
        collectionId: 'col-inheritance',
        decisionId: 'dt-inherit',
    },
]);

const EXTENDED_QUICKCARD_TOPICS = QUICK_CARDS_100.map((c) => {
    const s = String(c.series || '');
    const isInherit = s.includes('มรดก');
    const isMortgage = s.includes('จำนอง') || s.includes('ขายฝาก');
    return Object.freeze({
        id: `topic-${c.id}`,
        group: s || 'การ์ดสรุป',
        label: c.tabLabel || c.headline || c.id,
        quickCardId: c.id,
        checklistId: isInherit ? 'chk-inheritance' : isMortgage ? 'chk-mortgage' : null,
        collectionId: isInherit ? 'col-inheritance' : isMortgage ? 'col-mortgage' : null,
        decisionId: isInherit ? 'dt-inherit' : null,
    });
});

export const ALL_STUDY_TOPICS = Object.freeze(
    [...DEFAULT_STUDY_TOPICS, ...EXTENDED_QUICKCARD_TOPICS].sort((a, b) =>
        String(a.group || '').localeCompare(String(b.group || ''), 'th')
    )
);

export function groupStudyTopics(topics = DEFAULT_STUDY_TOPICS) {
    const groups = new Map();
    for (const topic of topics) {
        const g = topic.group || 'ทั่วไป';
        if (!groups.has(g)) groups.set(g, []);
        groups.get(g).push(topic);
    }
    return Array.from(groups.entries()).map(([group, items]) => ({ group, items }));
}

export function resolveStudyTopicBundle(topicId, { quickCards = [], checklists = [], collections = [], decisionTrees = [] } = {}) {
    const topic = ALL_STUDY_TOPICS.find((t) => t.id === topicId) || DEFAULT_STUDY_TOPICS[0];
    return {
        topic,
        quickCard: quickCards.find((q) => q.id === topic.quickCardId) || quickCards[0] || null,
        checklist: topic.checklistId ? (checklists.find((c) => c.id === topic.checklistId) || null) : null,
        collection: topic.collectionId ? (collections.find((c) => c.id === topic.collectionId) || null) : null,
        decisionTree: topic.decisionId ? (decisionTrees.find((d) => d.id === topic.decisionId) || null) : null,
    };
}
