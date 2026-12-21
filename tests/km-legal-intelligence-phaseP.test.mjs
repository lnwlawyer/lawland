import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  buildAmendmentTimeline,
  formatVerificationBadge,
  findCitedByReferences,
  searchGlossary,
  DEFAULT_DECISION_TREES,
  evaluateDecisionStep,
} from '../src/km-legal-intelligence.mjs';

test('buildAmendmentTimeline normalizes chronological amendment steps', () => {
  const steps = buildAmendmentTimeline({
    amendments: [
      { year: '2535', label: 'ระเบียบฉบับหลัก', status: 'origin' },
      { year: '2567', label: 'ฉบับปรับปรุงปัจจุบัน', status: 'current' },
    ],
  });
  assert.equal(steps.length, 2);
  assert.equal(steps[0].status, 'origin');
  assert.equal(steps[1].status, 'current');
});

test('formatVerificationBadge distinguishes verified, expiring, and unverified states', () => {
  const ok = formatVerificationBadge({ verifiedBy: 'กองทะเบียน', verifiedAt: 'ธ.ค. 69', reviewDueDate: '2027-06-01' }, '2026-12-20');
  assert.equal(ok.state, 'verified');
  assert.match(ok.text, /กองทะเบียน/);

  const exp = formatVerificationBadge({ verifiedBy: 'กองรังวัด', reviewDueDate: '2026-11-01' }, '2026-12-20');
  assert.equal(exp.state, 'expiring');

  const none = formatVerificationBadge({});
  assert.equal(none.state, 'unverified');
});

test('findCitedByReferences returns articles and Q&A threads citing a document', () => {
  const refs = findCitedByReferences(
    { id: 'd1', url: 'https://example.com/d1.pdf' },
    {
      articles: [
        { id: 'a1', status: 'published', title: 'SOP โอนมรดก', relatedDocId: 'd1' },
        { id: 'a2', status: 'draft', title: 'ร่างยังไม่เผยแพร่', relatedDocId: 'd1' },
      ],
      questions: [{ id: 'q1', title: 'ถามเรื่องโอนมรดก', answerDocId: 'd1' }],
    }
  );
  assert.equal(refs.length, 2);
  assert.deepEqual(
    refs.map((r) => r.kind),
    ['article', 'qa']
  );
});

test('searchGlossary finds Thai land-law abbreviations and terms', () => {
  const res = searchGlossary('น.ส. 4');
  assert.ok(res.some((g) => g.term.includes('โฉนด')));
  const res2 = searchGlossary('ทรัพย์อิงสิทธิ');
  assert.equal(res2.length, 1);
});

test('evaluateDecisionStep walks GOV.UK-style decision trees to the right verdict', () => {
  const sbt = DEFAULT_DECISION_TREES.find((t) => t.id === 'dt-sbt');
  const step0 = evaluateDecisionStep(sbt, {});
  assert.equal(step0.done, false);
  const exempt = evaluateDecisionStep(sbt, { q1: true });
  assert.equal(exempt.done, true);
  assert.match(exempt.outcome.verdict, /ยกเว้น/);
  const taxed = evaluateDecisionStep(sbt, { q1: false, q2: false });
  assert.equal(taxed.done, true);
  assert.match(taxed.outcome.verdict, /3\.3%/);
});

test('Phase P wires timeline, verification sticker, cited-by, glossary search, and decision helper', () => {
  const app = fs.readFileSync('src/app.mjs', 'utf8');
  const css = fs.readFileSync('styles/main.css', 'utf8');

  assert.match(app, /km-legal-intelligence\.mjs/);
  assert.match(app, /formatVerificationBadge/);
  assert.match(app, /searchGlossary/);
  assert.match(app, /evaluateDecisionStep/);
  assert.match(app, /renderDocumentLifecycleInsights/);

  assert.match(css, /\.km-verified-sticker/);
  assert.match(css, /\.km-timeline/);
  assert.match(css, /\.km-decision-verdict/);
});
