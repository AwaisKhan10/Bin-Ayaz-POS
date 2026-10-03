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
 * Black HTML + SVG label (not image-only).
 * Thermal/Seagull drivers often print a blank page when the job is only a PNG
 * inside an invisible iframe — vector text/SVG is reliable.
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
  html, body {
    margin: 0;
    padding: 0;
    width: 40mm;
    height: 30mm;
    background: #ffffff !important;
    color: #000000 !important;
    font-family: Helvetica, Arial, sans-serif;
  }
  .sheet {
    width: 40mm;
    height: 30mm;
    margin: 0;
    padding: 1.5mm;
    overflow: hidden;
    page-break-after: always;
    break-after: page;
    page-break-inside: avoid;
    break-inside: avoid;
  }
  .sheet:last-child {
    page-break-after: auto;
    break-after: auto;
  }
  .label {
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    border: 0.35mm solid #000000;
    background: #ffffff;
    color: #000000;
  }
  .top, .bottom {
    display: grid;
    grid-template-columns: 1fr 1fr;
    flex: 0 0 auto;
    border-bottom: 0.25mm solid #000000;
  }
  .bottom {
    border-bottom: 0;
    border-top: 0.25mm solid #000000;
  }
  .cell {
    padding: 0.6mm 0.8mm;
    font-size: 7px;
    font-weight: 700;
    line-height: 1.1;
    color: #000000 !important;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .cell + .cell {
    border-left: 0.25mm solid #000000;
  }
  .mid {
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 0.5mm 0.8mm;
    color: #000000 !important;
  }
  .mid svg {
    display: block;
    width: 34mm;
    max-width: 100%;
    height: 9mm;
  }
  .code {
    margin-top: 0.4mm;
    font-size: 6.5px;
    font-family: ui-monospace, Menlo, monospace;
    font-weight: 700;
    color: #000000 !important;
  }
`;

export function buildBarcodeLabelHtml({ brand, article, barcode, color, size }) {
  const code = barcodePrintValue(barcode);
  if (!code) return "";
  const svg = barcodeSvgMarkup(code, { height: 36, width: 1.1 });
  if (!svg) return "";

  return `
    <div class="sheet">
      <div class="label">
        <div class="top">
          <div class="cell">${escapeHtml(brand || BRAND.shortName)}</div>
          <div class="cell">${escapeHtml(article || "")}</div>
        </div>
        <div class="mid">
          ${svg}
          <div class="code">${escapeHtml(code)}</div>
        </div>
        <div class="bottom">
          <div class="cell">${escapeHtml(color || "—")}</div>
          <div class="cell">${escapeHtml(size || "—")}</div>
        </div>
      </div>
    </div>
  `;
}

function runPrint(labels) {
  if (!labels.length) return false;
  printHtml({
    title: "Barcode label",
    styles: BARCODE_LABEL_STYLES,
    bodyHtml: labels.join(""),
  });
  return true;
}

export function printProductBarcodes(products, { copies = 1, color, size, barcode } = {}) {
  const list = (Array.isArray(products) ? products : [products]).filter(Boolean);
  if (!list.length) return false;

  const labels = [];
  list.forEach((product) => {
    const code = barcodePrintValue(barcode) || productScanCode(product);
    if (!code) return;
    const html = buildBarcodeLabelHtml({
      brand: BRAND.shortName,
      article: product.articleNumber || product.name,
      barcode: code,
      color: color ?? product.color,
      size: size ?? product.size,
    });
    if (!html) return;
    const count = Math.max(1, Math.min(100, Number(copies) || 1));
    for (let i = 0; i < count; i += 1) labels.push(html);
  });

  return runPrint(labels);
}

export function printBarcodeLabels(entries, { copies = 1 } = {}) {
  const list = (Array.isArray(entries) ? entries : [entries]).filter(Boolean);
  if (!list.length) return false;
  const labels = [];
  list.forEach((entry) => {
    const html = buildBarcodeLabelHtml(entry);
    if (!html) return;
    const count = Math.max(1, Math.min(100, Number(copies) || 1));
    for (let i = 0; i < count; i += 1) labels.push(html);
  });
  return runPrint(labels);
}
