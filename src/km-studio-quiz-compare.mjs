/**
 * Phase U: Quick Card Studio, Quick Legal Quiz & Side-by-Side Compare helpers.
 * Pure, dependency-free ES module for unit testing and browser runtime.
 */

export function validateQuickCardDraft(draft) {
    const title = String(draft?.title || '').trim();
    const badge = String(draft?.badge || '').trim();
    const banner = String(draft?.banner || title).trim();
    const note = String(draft?.note || '').trim();
    const source = String(draft?.source || 'คลังความรู้ LawLand').trim();
    const points = (Array.isArray(draft?.points) ? draft.points : String(draft?.points || '').split('\n'))
        .map((p) => String(p || '').trim())
        .filter(Boolean)
        .slice(0, 5);
    const checklistItems = (Array.isArray(draft?.checklistItems) ? draft.checklistItems : String(draft?.checklistItems || '').split('\n'))
        .map((p) => String(p || '').trim())
        .filter(Boolean)
        .slice(0, 6);

    if (title.length < 3) {
        return { ok: false, error: 'กรุณาระบุหัวข้อการ์ดสรุปอย่างน้อย 3 ตัวอักษร' };
    }
    if (!badge) {
        return { ok: false, error: 'กรุณาระบุเลขมาตราหรือกฎหมายอ้างอิง' };
    }
    if (!points.length) {
        return { ok: false, error: 'กรุณาระบุประเด็นสำคัญอย่างน้อย 1 ข้อ' };
    }

    return {
        ok: true,
        card: {
            id: 'qc-custom-' + Date.now(),
            series: 'การ์ดสรุปโดยทีม KM',
            banner: banner.slice(0, 48),
            badge: badge.slice(0, 36),
            title: title.slice(0, 140),
            points,
            note: note.slice(0, 220),
            source: source.slice(0, 120),
            checklistItems,
        },
    };
}

export const DEFAULT_QUICK_QUIZ = Object.freeze([
    {
        id: 'qz-1',
        question: 'ที่ดินมือเปล่า (น.ส.3 / น.ส.3 ก.) สามารถอ้างสิทธิ "ครอบครองปรปักษ์ 10 ปี" ตาม ป.พ.พ. ม. 1382 ได้หรือไม่?',
        options: [
            'ได้ หากครอบครองสงบ เปิดเผย เกิน 10 ปี',
            'ไม่ได้ เพราะมีเพียงสิทธิครอบครอง ใช้เกณฑ์แย่งการครอบครอง 1 ปี (ม. 1375)',
            'ได้เฉพาะกรณีมีคำสั่งศาลรับรอง',
        ],
        answerIdx: 1,
        sectionRef: 'ป.พ.พ. ม. 1382 และ ม. 1375',
        explanation: 'การครอบครองปรปักษ์ใช้ได้เฉพาะที่ดินที่มีกรรมสิทธิ์ (โฉนดที่ดิน) เท่านั้น ส่วน น.ส.3 / น.ส.3 ก. มีเพียงสิทธิครอบครอง',
        relatedArticleId: 'a1',
    },
    {
        id: 'qz-2',
        question: 'กรณีผู้ขายถือครองที่ดินไม่ถึง 5 ปี แต่มีชื่ออยู่ในทะเบียนบ้านหลังนั้นครบ 1 ปีบริบูรณ์ ต้องเสียภาษีธุรกิจเฉพาะ 3.3% หรือไม่?',
        options: [
            'ไม่ต้องเสียภาษีธุรกิจเฉพาะ 3.3% (ชำระอากรแสตมป์ 0.5% แทน)',
            'ต้องเสียทั้งภาษีธุรกิจเฉพาะ 3.3% และอากรแสตมป์ 0.5%',
            'ต้องเสียภาษีธุรกิจเฉพาะ 3.3% เสมอหากไม่ครบ 5 ปี',
        ],
        answerIdx: 0,
        sectionRef: 'พ.ร.ฎ. (ฉบับที่ 342) พ.ศ. 2541',
        explanation: 'การมีชื่อในทะเบียนบ้านครบ 1 ปีบริบูรณ์เข้าข้อยกเว้นภาษีธุรกิจเฉพาะ 3.3% ให้จัดเก็บอากรแสตมป์ 0.5% แทน',
        relatedArticleId: 'a3',
    },
    {
        id: 'qz-3',
        question: 'การขอจดทะเบียนรับมรดกที่ดินกรณี "ไม่มีคำสั่งศาลตั้งผู้จัดการมรดก" เจ้าพนักงานที่ดินต้องดำเนินการเรื่องประกาศอย่างไร?',
        options: [
            'จดทะเบียนโอนได้ทันทีภายในวันยื่นคำขอ',
            'สอบสวนทายาทและปิดประกาศรับมรดกไว้เป็นเวลา 30 วัน',
            'ปิดประกาศ 15 วันเฉพาะที่สำนักงานที่ดิน',
        ],
        answerIdx: 1,
        sectionRef: 'ประมวลกฎหมายที่ดิน ม. 81–82',
        explanation: 'หากไม่มีคำสั่งศาลตั้งผู้จัดการมรดก ต้องสอบสวนทายาทและปิดประกาศรับมรดก 30 วันก่อนจดทะเบียน',
        relatedArticleId: 'a2',
    },
]);

export function evaluateQuizAnswers(questions, selectedMap = {}) {
    const list = Array.isArray(questions) ? questions : [];
    let answered = 0;
    let correct = 0;
    const details = list.map((q) => {
        const picked = selectedMap[q.id];
        const isAnswered = typeof picked === 'number';
        const isCorrect = isAnswered && picked === q.answerIdx;
        if (isAnswered) answered += 1;
        if (isCorrect) correct += 1;
        return { id: q.id, isAnswered, isCorrect, answerIdx: q.answerIdx };
    });
    return {
        total: list.length,
        answered,
        correct,
        percent: list.length ? Math.round((correct / list.length) * 100) : 0,
        details,
    };
}

export function buildSideBySideComparison(leftItem, rightItem) {
    const leftTags = new Set((leftItem?.tags || []).map((t) => String(t).trim().toLowerCase()).filter(Boolean));
    const rightTags = new Set((rightItem?.tags || []).map((t) => String(t).trim().toLowerCase()).filter(Boolean));
    const sharedTags = [...leftTags].filter((t) => rightTags.has(t));
    const leftLines = String(leftItem?.body || leftItem?.summary || '').split('\n').map((s) => s.trim()).filter(Boolean);
    const rightLines = String(rightItem?.body || rightItem?.summary || '').split('\n').map((s) => s.trim()).filter(Boolean);
    return {
        leftTitle: String(leftItem?.title || 'รายการซ้าย'),
        rightTitle: String(rightItem?.title || 'รายการขวา'),
        sameItem: Boolean(leftItem?.id && rightItem?.id && leftItem.id === rightItem.id),
        sharedTags,
        leftPointCount: leftLines.length,
        rightPointCount: rightLines.length,
    };
}
