import { BRAND } from "@/config/brand";
import { productScanCode, barcodePrintValue } from "@/lib/barcode";
import { barcodeSvgMarkup } from "@/lib/barcode-svg";
import { printHtml } from "@/lib/print-document";

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * 40×30 mm card — HTML text + SVG barcode (what actually inked before).
 * PNG/absolute layouts were printing blank on 4BARCODE/Seagull.
 *
 * Multi-copy safe: body height is auto; each .card is one page.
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
  body {
    margin: 0;
    padding: 0;
    width: 40mm;
    background: #fff;
    color: #000;
    font-family: Helvetica, Arial, sans-serif;
  }
  .card {
    width: 40mm;
    height: 30mm;
    margin: 0;
    padding: 2mm 1.5mm 1.5mm;
    overflow: hidden;
    page-break-after: always;
    break-after: page;
    page-break-inside: avoid;
    break-inside: avoid;
  }
  .card:last-child {
    page-break-after: auto;
    break-after: auto;
  }
  .label {
    width: 100%;
    height: 100%;
    border: 0.3mm solid #000;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  .row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    flex: 0 0 auto;
  }
  .row-top { border-bottom: 0.3mm solid #000; }
  .row-bottom { border-top: 0.3mm solid #000; }
  .cell {
    padding: 0.55mm 0.7mm;
    font-size: 7px;
    font-weight: 700;
    line-height: 1.1;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .cell + .cell { border-left: 0.3mm solid #000; }
  .barcode-area {
    flex: 1 1 auto;
    min-height: 0;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 0.4mm 0.5mm;
  }
  .barcode-area svg {
    display: block;
    width: 32mm;
    max-width: 100%;
    height: 9mm;
    overflow: visible;
  }
  .barcode-code {
    margin-top: 0.35mm;
    font-size: 6.5px;
    font-family: ui-monospace, Menlo, monospace;
    font-weight: 700;
    letter-spacing: 0.02em;
  }
`;

let copySeq = 0;

export function buildBarcodeLabelHtml({ brand, article, barcode, color, size, copyIndex = 0 }) {
  const code = barcodePrintValue(barcode);
  if (!code) return "";

  // SVG — previously printed ink on this printer (PNG was blank).
  const svg = barcodeSvgMarkup(code, { height: 36, width: 1.2 });
  if (!svg) return "";

  copySeq += 1;
  const cardId = `c${copySeq}-${copyIndex}`;

  return `
    <div class="card" id="${escapeHtml(cardId)}" data-barcode="${escapeHtml(code)}">
      <div class="label">
        <div class="row row-top">
          <div class="cell">${escapeHtml(brand || BRAND.shortName)}</div>
          <div class="cell">${escapeHtml(article || "")}</div>
        </div>
        <div class="barcode-area">
          ${svg}
          <div class="barcode-code">${escapeHtml(code)}</div>
        </div>
        <div class="row row-bottom">
          <div class="cell">${escapeHtml(color || "—")}</div>
          <div class="cell">${escapeHtml(size || "—")}</div>
        </div>
      </div>
    </div>
  `;
}

function runPrint(cards) {
  if (!cards.length) return false;
  printHtml({
    title: "Barcode 40x30",
    styles: BARCODE_LABEL_STYLES,
    bodyHtml: cards.join(""),
  });
  return true;
}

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
