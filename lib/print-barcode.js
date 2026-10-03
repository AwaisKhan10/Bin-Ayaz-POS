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

/** Exact shop sticker size: 4cm × 3cm */
export const BARCODE_LABEL_STYLES = `
  @page { size: 40mm 30mm; margin: 0; }
  html, body {
    margin: 0;
    padding: 0;
    width: 40mm;
    height: 30mm;
    background: #fff;
    color: #000;
    font-family: Helvetica, Arial, sans-serif;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .label {
    width: 40mm;
    height: 30mm;
    box-sizing: border-box;
    padding: 1mm;
    display: flex;
    flex-direction: column;
    page-break-after: always;
    overflow: hidden;
  }
  .label:last-child { page-break-after: auto; }
  .top, .bottom {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0;
    border: 0.3mm solid #000;
    flex: 0 0 auto;
  }
  .cell {
    padding: 0.6mm 0.8mm;
    font-size: 7.5px;
    font-weight: 700;
    line-height: 1.15;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .cell + .cell { border-left: 0.3mm solid #000; }
  .mid {
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    border-left: 0.3mm solid #000;
    border-right: 0.3mm solid #000;
    padding: 0.4mm 0.6mm;
  }
  .mid svg {
    display: block;
    width: 34mm;
    max-width: 100%;
    height: 11mm;
  }
  .code {
    margin-top: 0.3mm;
    font-size: 7px;
    font-family: ui-monospace, Menlo, monospace;
    letter-spacing: 0.03em;
    font-weight: 700;
  }
`;

export function buildBarcodeLabelHtml({ brand, article, barcode, color, size }) {
  const code = barcodePrintValue(barcode);
  if (!code) return "";
  const svg = barcodeSvgMarkup(code, { height: 42, width: 1.15 });
  if (!svg) return "";
  return `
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
  `;
}

/**
 * Print 40mm × 30mm shop barcode stickers.
 * Accepts product(s) and optional color/size overrides.
 */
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

  if (!labels.length) return false;
  printHtml({
    title: "Barcode labels 40x30mm",
    styles: BARCODE_LABEL_STYLES,
    bodyHtml: labels.join(""),
  });
  return true;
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
  if (!labels.length) return false;
  printHtml({
    title: "Barcode labels 40x30mm",
    styles: BARCODE_LABEL_STYLES,
    bodyHtml: labels.join(""),
  });
  return true;
}
