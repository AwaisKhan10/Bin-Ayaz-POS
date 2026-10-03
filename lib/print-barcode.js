import { BRAND } from "@/config/brand";
import { productScanCode, barcodePrintValue } from "@/lib/barcode";
import { barcodeSvgMarkup, barcodePngDataUrl } from "@/lib/barcode-svg";
import { printBarcodeDocument } from "@/lib/print-document";

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Full standalone HTML document — same pattern as the working 80mm receipt print.
 * 40×30 mm sticker: Brand | Article, barcode, Color | Size.
 */
export function buildBarcodeLabelDocument(cardsHtml) {
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Barcode label</title>
  <style>
    @page { size: 40mm 30mm; margin: 0; }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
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
      padding: 1.5mm;
      overflow: hidden;
      page-break-after: always;
      break-after: page;
    }
    .card:last-child { page-break-after: auto; break-after: auto; }
    .label {
      width: 100%;
      height: 100%;
      border: 0.35mm solid #000;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      background: #fff;
      color: #000;
    }
    .row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      flex: 0 0 auto;
    }
    .row-top { border-bottom: 0.3mm solid #000; }
    .row-bottom { border-top: 0.3mm solid #000; }
    .cell {
      padding: 0.5mm 0.7mm;
      font-size: 7px;
      font-weight: 700;
      line-height: 1.1;
      color: #000;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    .cell + .cell { border-left: 0.3mm solid #000; }
    .barcode-area {
      flex: 1 1 auto;
      min-height: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 0.4mm 0.5mm;
      text-align: center;
    }
    .barcode-area svg,
    .barcode-area img {
      display: block;
      width: 32mm;
      max-width: 100%;
      height: 9mm;
      object-fit: contain;
      margin: 0 auto;
    }
    .barcode-code {
      margin-top: 0.35mm;
      font-size: 6.5px;
      font-family: ui-monospace, Menlo, monospace;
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

  const svg = barcodeSvgMarkup(code, { height: 36, width: 1.2 });
  const png = barcodePngDataUrl(code, { height: 36, width: 1.2 });
  // Prefer PNG img (receipt-style assets print); keep SVG as extra if PNG fails.
  const mark = png
    ? `<img src="${png}" width="256" height="36" alt="${escapeHtml(code)}" />`
    : svg;
  if (!mark) return "";

  return `
    <div class="card">
      <div class="label">
        <div class="row row-top">
          <div class="cell">${escapeHtml(brand || BRAND.shortName)}</div>
          <div class="cell">${escapeHtml(article || "")}</div>
        </div>
        <div class="barcode-area">
          ${mark}
          <div class="barcode-code">${escapeHtml(code)}</div>
        </div>
        <div class="row row-bottom">
          <div class="cell">${escapeHtml(color || "—")}</div>
          <div class="cell">${escapeHtml(size || "—")}</div>
        </div>
      </div>
    </div>`;
}

function runPrint(cards) {
  if (!cards.length) return false;
  // Same proven path as invoice/receipt print (popup + afterprint).
  printBarcodeDocument(buildBarcodeLabelDocument(cards.join("")));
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

/** Kept for preview helpers that imported styles before. */
export const BARCODE_LABEL_STYLES = "";
export function buildBarcodeLabelHtml(fields) {
  return buildOneCard(fields);
}
