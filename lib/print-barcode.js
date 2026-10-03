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
 * Physical sticker: 40mm × 30mm landscape.
 * Printers feed along the short edge and often treat landscape pages as
 * tall — that spills across two labels. We send a portrait page (30×40)
 * and rotate the landscape artwork 90° so it lands horizontal on one card.
 */
export const BARCODE_LABEL_STYLES = `
  @page {
    size: 30mm 40mm;
    margin: 0;
  }
  html, body {
    margin: 0;
    padding: 0;
    width: 30mm;
    height: 40mm;
    background: #fff;
    color: #000;
    font-family: Helvetica, Arial, sans-serif;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .sheet {
    position: relative;
    width: 30mm;
    height: 40mm;
    box-sizing: border-box;
    overflow: hidden;
    page-break-after: always;
    break-after: page;
  }
  .sheet:last-child {
    page-break-after: auto;
    break-after: auto;
  }
  .label {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 36mm;
    height: 26mm;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    transform: translate(-50%, -50%) rotate(-90deg);
    transform-origin: center center;
  }
  .top, .bottom {
    display: grid;
    grid-template-columns: 1fr 1fr;
    border: 0.25mm solid #000;
    flex: 0 0 auto;
  }
  .cell {
    padding: 0.4mm 0.55mm;
    font-size: 5.8px;
    font-weight: 700;
    line-height: 1.1;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .cell + .cell { border-left: 0.25mm solid #000; }
  .mid {
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    border-left: 0.25mm solid #000;
    border-right: 0.25mm solid #000;
    padding: 0.25mm 0.4mm;
  }
  .mid svg {
    display: block;
    width: 30mm;
    max-width: 100%;
    height: 7mm;
  }
  .code {
    margin-top: 0.15mm;
    font-size: 5.4px;
    font-family: ui-monospace, Menlo, monospace;
    letter-spacing: 0.02em;
    font-weight: 700;
  }
`;

export function buildBarcodeLabelHtml({ brand, article, barcode, color, size }) {
  const code = barcodePrintValue(barcode);
  if (!code) return "";
  const svg = barcodeSvgMarkup(code, { height: 28, width: 0.9 });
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

/** Print 40×30mm shop barcode stickers (horizontal on one label). */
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
    title: "Barcode labels 40x30",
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
    title: "Barcode labels 40x30",
    styles: BARCODE_LABEL_STYLES,
    bodyHtml: labels.join(""),
  });
  return true;
}
