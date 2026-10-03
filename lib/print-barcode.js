import { BRAND } from "@/config/brand";
import { productScanCode, barcodePrintValue } from "@/lib/barcode";
import { barcodePngDataUrl } from "@/lib/barcode-svg";
import { printHtml } from "@/lib/print-document";

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Physical card: 40mm × 30mm (4×3 cm).
 *
 * Critical print rules:
 * - body height is AUTO (never fixed to one card) so N copies = N pages
 * - each .card is exactly one page, overflow:hidden, break-inside:avoid
 * - barcode is a PNG <img> (thermal-safe); rendered fresh per card/copy
 * - barcode lives in a fixed .barcode-area and cannot grow the card
 */
export const BARCODE_LABEL_STYLES = `
  @page {
    size: 40mm 30mm;
    margin: 0;
  }

  * {
    box-sizing: border-box;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
    color-adjust: exact !important;
  }

  html {
    margin: 0;
    padding: 0;
    background: #fff;
  }

  /* IMPORTANT: do NOT set body height to 30mm — that clips every copy after #1 */
  body {
    margin: 0;
    padding: 0;
    width: 40mm;
    background: #fff;
    color: #000;
    font-family: Helvetica, Arial, sans-serif;
  }

  .card {
    position: relative;
    width: 40mm;
    height: 30mm;
    margin: 0;
    padding: 0;
    overflow: hidden;
    page-break-after: always;
    break-after: page;
    page-break-inside: avoid;
    break-inside: avoid;
    page-break-before: auto;
    break-before: auto;
  }

  .card:last-child {
    page-break-after: auto;
    break-after: auto;
  }

  .card-inner {
    position: absolute;
    left: 1.6mm;
    right: 1.6mm;
    top: 2.2mm;
    bottom: 1.6mm;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    border: 0.28mm solid #000;
    background: #fff;
  }

  .row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    flex: 0 0 auto;
  }

  .row-top { border-bottom: 0.28mm solid #000; }
  .row-bottom { border-top: 0.28mm solid #000; }

  .cell {
    padding: 0.5mm 0.65mm;
    font-size: 6.8px;
    font-weight: 700;
    line-height: 1.1;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .cell + .cell { border-left: 0.28mm solid #000; }

  .barcode-area {
    flex: 1 1 auto;
    min-height: 0;
    max-height: 100%;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 0.35mm 0.5mm;
  }

  .barcode-area img {
    display: block;
    width: 32mm;
    height: 8.5mm;
    max-width: 100%;
    max-height: 9mm;
    object-fit: contain;
    object-position: center;
  }

  .barcode-code {
    margin-top: 0.3mm;
    font-size: 6.2px;
    font-family: ui-monospace, Menlo, monospace;
    letter-spacing: 0.02em;
    font-weight: 700;
    line-height: 1;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 100%;
  }

  @media print {
    .card {
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .barcode-area img {
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
  }
`;

let copySeq = 0;

/**
 * Build ONE independent card HTML string.
 * Barcode PNG is generated fresh for this card (no shared DOM / overwritten SVG).
 */
export function buildBarcodeLabelHtml({ brand, article, barcode, color, size, copyIndex = 0 }) {
  const code = barcodePrintValue(barcode);
  if (!code) return "";

  const png = barcodePngDataUrl(code, { height: 40, width: 1.55 });
  if (!png) return "";

  copySeq += 1;
  const cardId = `card-${copySeq}-${copyIndex}-${code.slice(-6)}`;

  return `
    <section class="card" id="${escapeHtml(cardId)}" data-barcode="${escapeHtml(code)}" data-copy="${copyIndex + 1}">
      <div class="card-inner">
        <div class="row row-top">
          <div class="cell">${escapeHtml(brand || BRAND.shortName)}</div>
          <div class="cell">${escapeHtml(article || "")}</div>
        </div>
        <div class="barcode-area">
          <img src="${png}" width="256" height="68" alt="${escapeHtml(code)}" />
          <div class="barcode-code">${escapeHtml(code)}</div>
        </div>
        <div class="row row-bottom">
          <div class="cell">${escapeHtml(color || "—")}</div>
          <div class="cell">${escapeHtml(size || "—")}</div>
        </div>
      </div>
    </section>
  `;
}

function runPrint(cards) {
  if (!cards.length) return false;
  printHtml({
    title: "Barcode labels 40x30",
    styles: BARCODE_LABEL_STYLES,
    bodyHtml: cards.join(""),
  });
  return true;
}

/**
 * Print N independent copies. Each copy is a full card HTML with its own barcode image.
 * Reprinting does not shift content — every copy is a new page-sized card.
 */
export function printProductBarcodes(products, { copies = 1, color, size, barcode } = {}) {
  const list = (Array.isArray(products) ? products : [products]).filter(Boolean);
  if (!list.length) return false;

  const cards = [];
  list.forEach((product) => {
    const code = barcodePrintValue(barcode) || productScanCode(product);
    if (!code) return;
    const count = Math.max(1, Math.min(100, Number(copies) || 1));
    for (let i = 0; i < count; i += 1) {
      const html = buildBarcodeLabelHtml({
        brand: BRAND.shortName,
        article: product.articleNumber || product.name,
        barcode: code,
        color: color ?? product.color,
        size: size ?? product.size,
        copyIndex: i,
      });
      if (html) cards.push(html);
    }
  });

  return runPrint(cards);
}

export function printBarcodeLabels(entries, { copies = 1 } = {}) {
  const list = (Array.isArray(entries) ? entries : [entries]).filter(Boolean);
  if (!list.length) return false;
  const cards = [];
  list.forEach((entry) => {
    const count = Math.max(1, Math.min(100, Number(copies) || 1));
    for (let i = 0; i < count; i += 1) {
      const html = buildBarcodeLabelHtml({ ...entry, copyIndex: i });
      if (html) cards.push(html);
    }
  });
  return runPrint(cards);
}
