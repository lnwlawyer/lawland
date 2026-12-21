import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
    validateQuickCardDraft,
    DEFAULT_QUICK_QUIZ,
    evaluateQuizAnswers,
    buildSideBySideComparison,
} from '../src/km-studio-quiz-compare.mjs';

test('Phase U: validateQuickCardDraft validates required fields and normalizes points', () => {
    const bad = validateQuickCardDraft({ title: 'สั้น', badge: '', points: '' });
    assert.equal(bad.ok, false);

    const good = validateQuickCardDraft({
        title: 'การจดทะเบียนภาระจำยอม',
        badge: 'ป.พ.พ. ม. 1387',
        points: 'ต้องมีสามยทรัพย์และภารยทรัพย์\nจดทะเบียนต่อพนักงานเจ้าหน้าที่จึงบริบูรณ์',
        note: 'ตรวจแผนที่แนวทางภาระจำยอมให้ชัดเจน',
        checklistItems: 'โฉนดทั้งสองแปลง\nบันทึกข้อตกลงภาระจำยอม',
    });
    assert.equal(good.ok, true);
    assert.equal(good.card.points.length, 2);
    assert.equal(good.card.checklistItems.length, 2);
});

test('Phase U: evaluateQuizAnswers calculates score and percentage accurately', () => {
    const res = evaluateQuizAnswers(DEFAULT_QUICK_QUIZ, {
        'qz-1': 1,
        'qz-2': 0,
        'qz-3': 0,
    });
    assert.equal(res.total, 3);
    assert.equal(res.answered, 3);
    assert.equal(res.correct, 2);
    assert.equal(res.percent, 67);
});

test('Phase U: buildSideBySideComparison detects shared tags and line counts', () => {
    const cmp = buildSideBySideComparison(
        { id: 'a1', title: 'ฎีกาปรปักษ์', tags: ['โฉนด', 'มรดก'], body: 'บรรทัด 1\nบรรทัด 2' },
        { id: 'a2', title: 'SOP โอนมรดก', tags: ['มรดก', 'ศาล'], body: 'บรรทัด A' }
    );
    assert.equal(cmp.sameItem, false);
    assert.deepEqual(cmp.sharedTags, ['มรดก']);
    assert.equal(cmp.leftPointCount, 2);
    assert.equal(cmp.rightPointCount, 1);
});

test('Phase U: app.mjs and main.css wire Quick Card Studio, Quiz, and Side-by-Side Compare', () => {
    const appSrc = fs.readFileSync(new URL('../src/app.mjs', import.meta.url), 'utf8');
    const cssSrc = fs.readFileSync(new URL('../styles/main.css', import.meta.url), 'utf8');
    assert.match(appSrc, /km-studio-quiz-compare\.mjs/);
    assert.match(appSrc, /kmQuickCardStudio/);
    assert.match(appSrc, /kmQuickQuizPanel/);
    assert.match(appSrc, /kmCompareModal/);
    assert.match(cssSrc, /\.km-compare-grid/);
});
