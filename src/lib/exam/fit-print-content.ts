import { A4_PRINT_CONTENT_WIDTH_PX } from "./exam-regions";

/** 先让表格避开浮动的二维码，只有整行仍放不下的内容才缩放。保留 A4 比例供离线 HTML 和打印测量使用。 */
export function fitPrintContent(sheet: HTMLElement) {
    const blocks = Array.from(sheet.querySelectorAll<HTMLElement>(
        ".markdown-content table, .markdown-content .katex-display, .markdown-content .katex .base",
    )).filter(el => !el.parentElement?.closest("table, .katex-display, .base"));
    if (!blocks.length) return;
    for (const block of blocks) {
        block.removeAttribute("data-exam-fit");
        block.setAttribute("data-exam-measuring", "");
        block.style.removeProperty("--exam-scale");
        block.style.removeProperty("--exam-print-scale");
    }
    const sizes = blocks.map(block => {
        const row = block.closest<HTMLElement>(".exam-question, .exam-answer-key") ?? sheet;
        const style = getComputedStyle(row);
        const available = row.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
        return { block, width: Math.max(block.offsetWidth, block.scrollWidth), available };
    });
    for (const { block, width, available } of sizes) {
        if (available <= 0 || width <= Math.min(available, A4_PRINT_CONTENT_WIDTH_PX)) {
            block.removeAttribute("data-exam-measuring");
            continue;
        }
        // 数学字体在不同字号下逐字取整，宽度并非线性变化。分别实测屏幕和 A4 缩放后的宽度。
        const scale = (limit: number) => {
            if (width <= limit) return "1";
            let factor = (limit - 2) / width;
            for (let step = 0; step < 5; step++) {
                block.style.zoom = String(factor);
                const actual = block.getBoundingClientRect().width;
                if (actual <= limit) break;
                factor *= Math.min(0.90, (limit - 2) / actual);
            }
            block.style.removeProperty("zoom");
            return String(factor);
        };

        block.style.setProperty("--exam-scale", scale(available));
        block.style.setProperty("--exam-print-scale", scale(A4_PRINT_CONTENT_WIDTH_PX));
        block.removeAttribute("data-exam-measuring");
        block.dataset.examFit = "";
    }
}
