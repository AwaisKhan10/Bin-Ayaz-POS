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
 * BIG barcode label — fills 100% of the printer page so it cannot
 * shrink to a tiny corner speck. Same print path as working receipt.
 */
function buildBigLabelDocument(cardsHtml) {
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Barcode BIG</title>
  <style>
    @page { margin: 0; }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      background: #fff;
      color: #000;
      font-family: Helvetica, Arial, sans-serif;
    }
    .sheet {
      width: 100%;
      height: 100%;
      margin: 0;
      padding: 2%;
      page-break-after: always;
      break-after: page;
      page-break-inside: avoid;
      overflow: hidden;
    }
    .sheet:last-child {
      page-break-after: auto;
      break-after: auto;
    }
    .label {
      width: 100%;
      height: 100%;
      border: 3px solid #000;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      background: #fff;
      color: #000;
    }
    .top, .bottom {
      display: flex;
      flex: 0 0 auto;
      width: 100%;
      border-bottom: 2px solid #000;
    }
    .bottom {
      border-bottom: 0;
      border-top: 2px solid #000;
    }
    .cell {
      flex: 1 1 50%;
      width: 50%;
      padding: 2% 3%;
      font-size: 16px;
      font-weight: 900;
      line-height: 1.15;
      color: #000;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    .cell + .cell { border-left: 2px solid #000; }
    .mid {
      flex: 1 1 auto;
      min-height: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 2%;
      text-align: center;
    }
    .mid svg {
      display: block;
      width: 96% !important;
      max-width: 96%;
      height: 48% !important;
      min-height: 40px;
    }
    .code {
      margin-top: 4px;
      font-size: 14px;
      font-family: ui-monospace, Menlo, monospace;
      font-weight: 900;
      letter-spacing: 1px;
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

  // Thick / tall bars so heat is obvious on the sticker
  const svg = barcodeSvgMarkup(code, { height: 90, width: 2.2 });
  if (!svg) return "";

  return `
    <div class="sheet">
      <div class="label">
        <div class="top">
          <div class="cell">${esc(brand || BRAND.shortName)}</div>
          <div class="cell">${esc(article || "")}</div>
        </div>
        <div class="mid">
          ${svg}
          <div class="code">${esc(code)}</div>
        </div>
        <div class="bottom">
          <div class="cell">${esc(color || "—")}</div>
          <div class="cell">${esc(size || "—")}</div>
        </div>
      </div>
    </div>`;
}

function runPrint(cards) {
  if (!cards.length) return false;
  // Same proven path as invoice/receipt
  printReceiptDocument(buildBigLabelDocument(cards.join("")));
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
