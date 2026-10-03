import { BRAND } from "@/config/brand";
import { productScanCode, barcodePrintValue } from "@/lib/barcode";
import { printHtml } from "@/lib/print-document";
import JsBarcode from "jsbarcode";

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Build CODE128 as HTML black/white bars (no SVG).
 * Many thermal + Seagull drivers skip SVG and print a white sticker.
 */
function barcodeBarsHtml(code) {
  if (typeof document === "undefined") return "";
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  try {
    JsBarcode(svg, code, {
      format: "CODE128",
      height: 40,
      width: 2,
      displayValue: false,
      margin: 0,
      background: "#ffffff",
      lineColor: "#000000",
      valid: () => true,
    });
  } catch {
    return "";
  }

  const rects = [...svg.querySelectorAll("rect")];
  if (!rects.length) return "";

  const widths = rects.map((r) => Number(r.getAttribute("width") || 0));
  const maxW = Math.max(...widths, 0);

  // Drop the wide white background rect; keep black modules only.
  const bars = rects.filter((r) => {
    const fill = (r.getAttribute("fill") || "").toLowerCase();
    const w = Number(r.getAttribute("width") || 0);
    if (w <= 0) return false;
    if (fill === "#ffffff" || fill === "#fff" || fill === "white") return false;
    if (maxW > 0 && w >= maxW * 0.85) return false;
    return true;
  });

  if (!bars.length) return "";

  const parts = bars.map((r) => {
    const w = Math.max(1, Math.round(Number(r.getAttribute("width") || 1)));
    return `<span style="display:inline-block;width:${w}px;height:28px;background:#000000 !important;margin:0;padding:0;font-size:0;line-height:0;"></span>`;
  });

  return `<div style="display:block;text-align:center;line-height:0;font-size:0;white-space:nowrap;overflow:hidden;max-width:100%;">${parts.join("")}</div>`;

/**
 * Fill the printer's page (stock size from driver).
 * Table + HTML bars = thermal heat marks. No flex/SVG/PNG-only jobs.
 */
export const BARCODE_LABEL_STYLES = `
  @page {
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
    width: 100%;
    height: 100%;
    background: #fff !important;
    color: #000 !important;
    font-family: Arial, Helvetica, sans-serif;
  }
  .card {
    width: 100%;
    height: 100%;
    margin: 0;
    padding: 2%;
    page-break-after: always;
    break-after: page;
  }
  .card:last-child {
    page-break-after: auto;
    break-after: auto;
  }
  table.label {
    width: 100%;
    height: 100%;
    border-collapse: collapse;
    border: 2px solid #000;
    table-layout: fixed;
  }
  table.label td {
    border: 1px solid #000;
    color: #000 !important;
    background: #fff !important;
    font-weight: 700;
    font-size: 11px;
    padding: 3px 4px;
    vertical-align: middle;
    overflow: hidden;
    white-space: nowrap;
  }
  td.mid {
    text-align: center;
    height: 55%;
    padding: 4px 2px;
  }
  .code {
    display: block;
    margin-top: 3px;
    font-size: 10px;
    font-family: Consolas, "Courier New", monospace;
    font-weight: 700;
    letter-spacing: 0.5px;
    line-height: 1.2;
  }
`;

let copySeq = 0;

export function buildBarcodeLabelHtml({ brand, article, barcode, color, size, copyIndex = 0 }) {
  const code = barcodePrintValue(barcode);
  if (!code) return "";

  const bars = barcodeBarsHtml(code);
  if (!bars) return "";

  copySeq += 1;
  const cardId = `c${copySeq}-${copyIndex}`;

  return `
    <div class="card" id="${escapeHtml(cardId)}">
      <table class="label" cellspacing="0" cellpadding="0">
        <tr>
          <td width="50%">${escapeHtml(brand || BRAND.shortName)}</td>
          <td width="50%">${escapeHtml(article || "")}</td>
        </tr>
        <tr>
          <td class="mid" colspan="2">
            ${bars}
            <span class="code">${escapeHtml(code)}</span>
          </td>
        </tr>
        <tr>
          <td width="50%">${escapeHtml(color || "—")}</td>
          <td width="50%">${escapeHtml(size || "—")}</td>
        </tr>
      </table>
    </div>
  `;
}

function runPrint(cards) {
  if (!cards.length) return false;
  printHtml({
    title: "Barcode label",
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
