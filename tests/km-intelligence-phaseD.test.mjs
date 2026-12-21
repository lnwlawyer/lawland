import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readAppScript, readAppStyles } from './helpers/app-source.mjs';
import {
  aggregateSearchInsights,
  retrieveGroundedContext,
  buildLegalAiPromptPayload,
  composeLocalGroundedAnswer,
  buildAnalyticsCsv,
  LEGAL_AI_DISCLAIMER,
} from '../src/km-intelligence.mjs';

const rules = readFileSync(new URL('../firestore/lawland.rules', import.meta.url), 'utf8');
const analyticsHtml = readFileSync(new URL('../admin-analytics.html', import.meta.url), 'utf8');

test('aggregateSearchInsights computes zero-result rate, knowledge gaps, and top queries', () => {
  const insights = aggregateSearchInsights([
    { query: 'ครอบครองปรปักษ์', resultCount: 0 },
    { query: 'ครอบครองปรปักษ์', resultCount: 0 },
    { query: 'โอนมรดก', resultCount: 4 },
    { query: 'a', resultCount: 0 }, // ignored (< 2 chars)
  ]);
  assert.equal(insights.totalSearches, 3);
  assert.equal(insights.zeroResultCount, 2);
  assert.equal(insights.zeroResultRate, 66.7);
  assert.equal(insights.zeroResultGaps[0].query, 'ครอบครองปรปักษ์');
  assert.equal(insights.zeroResultGaps[0].count, 2);
  assert.equal(insights.topQueries[0].query, 'ครอบครองปรปักษ์');
});

test('retrieveGroundedContext prioritizes active docs and KM articles over repealed docs', () => {
  const matches = retrieveGroundedContext('ครอบครองปรปักษ์ โฉนด', {
    documents: [
      {
        title: 'ระเบียบเดิม ครอบครองปรปักษ์ โฉนด',
        url: 'https://example.com/old.pdf',
        status: 'published',
        legalStatus: 'repealed',
      },
      {
        title: 'แนวทางปฏิบัติ ครอบครองปรปักษ์ โฉนด',
        url: 'https://example.com/active.pdf',
        status: 'published',
        legalStatus: 'active',
        buddhistYear: 2567,
      },
    ],
    articles: [
      {
        title: 'สรุปฎีกา ครอบครองปรปักษ์ โฉนด',
        kind: 'case-brief',
        summary: 'แนววินิจฉัยศาลฎีกาเรื่องโฉนด',
        body: 'มาตรา 1382',
        status: 'published',
      },
    ],
  });

  assert.equal(matches.length, 3);
  assert.notEqual(matches[0].legalStatus, 'repealed');
  assert.equal(matches[matches.length - 1].legalStatus, 'repealed');

  const payload = buildLegalAiPromptPayload('ครอบครองปรปักษ์ โฉนด', matches);
  assert.equal(payload.citations.length, 3);

  const localReply = composeLocalGroundedAnswer('ครอบครองปรปักษ์ โฉนด', matches);
  assert.equal(localReply.hasRepealedWarning, true);
  assert.ok(localReply.answer.includes(LEGAL_AI_DISCLAIMER));
});

test('buildAnalyticsCsv neutralizes spreadsheet formula injection', () => {
  const csv = buildAnalyticsCsv({
    zeroResultGaps: [{ query: '=CMD()', count: 2 }],
    topQueries: [{ query: '+SUM(A1)', count: 2, zeroCount: 2 }],
  });
  assert.ok(csv.includes("\"'=CMD()\""));
  assert.ok(csv.includes("\"'+SUM(A1)\""));
});

test('Phase D wires telemetry rules, AI Legal KM Assistant UI, and Admin Analytics dashboard', () => {
  const appJs = readAppScript();
  const css = readAppStyles();

  assert.match(rules, /match \/kmSearchTelemetry\/\{entryId\}/);
  assert.match(rules, /allow get,list,delete: if admin\(\)/);

  assert.ok(appJs.includes("from './km-intelligence.mjs'"));
  assert.ok(appJs.includes('data-content-id="km-assistant"'));
  assert.ok(appJs.includes('id="kmAiQuestion"'));
  assert.ok(appJs.includes('recordKmSearchTelemetry'));
  assert.ok(css.includes('.km-ai-answer'));

  assert.ok(analyticsHtml.includes('aggregateSearchInsights'));
  assert.ok(analyticsHtml.includes('id="exportAnalyticsCsv"'));
  assert.ok(analyticsHtml.includes('getIdTokenResult(true)'));
});
