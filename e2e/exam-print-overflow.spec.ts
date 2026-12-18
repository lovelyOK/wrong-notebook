import { test, expect } from './support/fixtures';
import { createExam } from './support/exam-flows';

test('试卷根号表格、分数和多项式在预览及打印时均不出现内部滚动条', async ({ page, scenario }) => {
    test.setTimeout(120000);
    await scenario.item('A');
    await scenario.item('B');
    const paperId = await createExam(page, scenario);
    await expect.poll(async () => (await scenario.db.examPaper.findUniqueOrThrow({ where: { id: paperId } })).status).toBe('ready');
    const questions = await scenario.db.examQuestion.findMany({ where: { paperId } });
    const cell = '$123456789012345$';
    const text = [
        String.raw`先观察，后回答问题。

| $a$ | … | 0.000 001 | 0.000 1 | 0.01 | 1 |
|---|---|---|---|---|---|
| $\sqrt a$ | … | 0.001 | 0.01 | 0.1 | 1 |
| $a$ | 100 | 10 000 | 1 000 000 | … | — |
| $\sqrt a$ | 10 | 100 | 1000 | … | — |`,
        String.raw`请按字母 $x$ 降幂排列：

$3x+6x^2-2x^3+5\xrightarrow{按 x 降幂排列}-2x^3+6x^2+3x+5$

（1）$7-5x+3x^2-4x^3$

（2）$\frac25x-7x^2y+6x^4y-0.5x^3+4$

` + '|' + (cell + '|').repeat(9) + '\n|' + '---|'.repeat(9) + '\n|' + (cell + '|').repeat(9),
    ];
    for (const [index, q] of questions.entries()) {
        await scenario.db.examQuestion.update({ where: { id: q.id }, data: { questionText: text[index] } });
    }
    await page.setViewportSize({ width: 680, height: 980 });
    await page.goto('/exams/' + paperId + '/print');
    const sheet = page.locator('.exam-sheet');
    await expect(sheet.locator('table')).toHaveCount(2);
    await expect(sheet.locator('.mfrac').first()).toBeAttached();
    await page.evaluate(() => document.fonts.ready);
    for (const enabled of [true, false]) {
        await page.emulateMedia({ media: 'screen' });
        const toggle = page.getByRole('checkbox', { name: '每题打印定位二维码' });
        if ((await toggle.isChecked()) !== enabled) await toggle.click();
        await expect(sheet.locator('.exam-qr-marker')).toHaveCount(enabled ? 2 : 0);
        for (const media of ['screen', 'print'] as const) {
            await page.emulateMedia({ media });
            await expect.poll(() => sheet.evaluate(root => {
                const nodes = root.querySelectorAll('.markdown-content, .markdown-content .overflow-x-auto, .katex-display');
                if (Array.from(nodes).some(n => getComputedStyle(n).overflowY !== 'visible')) return '滚动条';
                for (const el of root.querySelectorAll('table, .katex .base')) {
                    const q = el.closest('.exam-question')!;
                    const r = el.getBoundingClientRect();
                    const box = q.getBoundingClientRect();
                    const qr = q.querySelector('.exam-qr-marker')?.getBoundingClientRect();
                    if (r.right > box.right + 1 || r.left < box.left - 1) return [el.tagName, r.left, r.right, box.right, getComputedStyle(el).zoom].join(' ');
                    if (qr && r.top < qr.bottom && r.right > qr.left) return '二维码重叠';
                }
                return '正常';
            })).toBe('正常');
        }
    }
});
