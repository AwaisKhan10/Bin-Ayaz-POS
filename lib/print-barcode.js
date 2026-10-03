import { BRAND } from "@/config/brand";
import { productScanCode, barcodePrintValue } from "@/lib/barcode";
import { barcodeSvgMarkup } from "@/lib/barcode-svg";
import { printReceiptDocument } from "@/lib/print-document";

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Pin barcode sticker to the TOP of each label (no center/rotate offset).
 * Previous bottom-corner marks = content was shifted down; keep origin at 0,0.
 */
function buildBarcodeLabelDocument(cardsHtml) {
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Barcode sticker top</title>
  <style>
    @page {
      size: 40mm 30mm;
      margin: 0;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
      margin: 0 !important;
      padding: 0 !important;
      width: 40mm;
      height: 30mm;
      background: #fff;
      color: #000;
      font-family: Helvetica, Arial, sans-serif;
    }
    .sheet {
      position: relative;
      top: 0;
      left: 0;
      width: 40mm;
      height: 30mm;
      margin: 0;
      padding: 0;
      overflow: hidden;
      page-break-after: always;
      break-after: page;
      page-break-inside: avoid;
    }
    .sheet:last-child {
      page-break-after: auto;
      break-after: auto;
    }
    .card {
      position: absolute;
      top: 0;
      left: 0;
      width: 40mm;
      height: 30mm;
      margin: 0;
      padding: 1mm 1.2mm 1mm;
      overflow: hidden;
    }
    .label {
      width: 100%;
      height: 100%;
      border: 0.3mm solid #000;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      background: #fff;
      color: #000;
    }
    .row {
      display: flex;
      flex: 0 0 auto;
      width: 100%;
    }
    .row-top { border-bottom: 0.25mm solid #000; }
    .row-bottom { border-top: 0.25mm solid #000; }
    .cell {
      flex: 1 1 50%;
      width: 50%;
      padding: 0.5mm 0.6mm;
      font-size: 6.5px;
      font-weight: 700;
      line-height: 1.1;
      color: #000;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    .cell + .cell { border-left: 0.25mm solid #000; }
    .barcode-area {
      flex: 1 1 auto;
      min-height: 0;
      text-align: center;
      padding: 0.35mm;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: flex-start;
      padding-top: 0.8mm;
    }
    .barcode-area svg {
      display: block;
      margin: 0 auto;
      max-width: 34mm;
      height: 9mm;
    }
    .code {
      margin-top: 0.25mm;
      font-family: ui-monospace, Menlo, monospace;
      font-size: 6px;
      font-weight: 700;
      color: #000;
    }
  </style>
</head>
<body>
${cardsHtml}
</body>
</html>`;
}

function buildOneCard({ brand, article, barcode, color, size }) {
  const code = barcodePrintValue(barcode);
  if (!code) return "";

  const svg = barcodeSvgMarkup(code, { height: 38, width: 1.3 });
  if (!svg) return "";

  return `
    <div class="sheet">
      <div class="card">
        <div class="label">
          <div class="row row-top">
            <div class="cell">${esc(brand || BRAND.shortName)}</div>
            <div class="cell">${esc(article || "")}</div>
          </div>
          <div class="barcode-area">
            ${svg}
            <div class="code">${esc(code)}</div>
          </div>
          <div class="row row-bottom">
            <div class="cell">${esc(color || "—")}</div>
            <div class="cell">${esc(size || "—")}</div>
          </div>
        </div>
      </div>
    </div>`;
}

function runPrint(cards) {
  if (!cards.length) return false;
  printReceiptDocument(buildBarcodeLabelDocument(cards.join("")));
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
      const html = buildOneCard({
        brand: BRAND.shortName,
        article: product.articleNumber || product.name,
        barcode: code,
        color: color ?? product.color,
        size: size ?? product.size,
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
      const html = buildOneCard(entry);
      if (html) cards.push(html);
    }
  });
  return runPrint(cards);
}

export function buildBarcodeLabelHtml(fields) {
  return buildOneCard(fields);
}
