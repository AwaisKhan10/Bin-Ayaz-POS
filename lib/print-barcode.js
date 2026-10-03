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

/** 40mm × 30mm at 8 dots/mm (203 DPI thermal). Always drawn horizontal. */
const MM = 8;
const LABEL_W = 40 * MM;
const LABEL_H = 30 * MM;
const INSET = 2 * MM;

/**
 * Draw one horizontal sticker to a data-URL PNG.
 * No CSS rotate / no Landscape dialog needed.
 */
export function renderBarcodeLabelPng({ brand, article, barcode, color, size }) {
  if (typeof document === "undefined") return "";
  const code = barcodePrintValue(barcode);
  if (!code) return "";

  const canvas = document.createElement("canvas");
  canvas.width = LABEL_W;
  canvas.height = LABEL_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, LABEL_W, LABEL_H);

  const x = INSET;
  const y = INSET;
  const w = LABEL_W - INSET * 2;
  const h = LABEL_H - INSET * 2;
  const rowH = Math.round(h * 0.22);
  const midH = h - rowH * 2;

  ctx.strokeStyle = "#000000";
  ctx.lineWidth = 1.5;

  // Top row: Brand | Article
  ctx.strokeRect(x, y, w, rowH);
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y);
  ctx.lineTo(x + w / 2, y + rowH);
  ctx.stroke();

  ctx.fillStyle = "#000000";
  ctx.font = `bold ${Math.round(5.2 * MM)}px Helvetica, Arial, sans-serif`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  const pad = Math.round(0.8 * MM);
  ctx.fillText(clipText(ctx, brand || BRAND.shortName, w / 2 - pad * 2), x + pad, y + rowH / 2);
  ctx.fillText(clipText(ctx, article || "", w / 2 - pad * 2), x + w / 2 + pad, y + rowH / 2);

  // Middle: barcode (horizontal)
  const midY = y + rowH;
  ctx.strokeRect(x, midY, w, midH);

  const barCanvas = document.createElement("canvas");
  try {
    JsBarcode(barCanvas, code, {
      format: "CODE128",
      height: Math.round(midH * 0.55),
      width: 1.4,
      displayValue: false,
      margin: 0,
      background: "#ffffff",
      lineColor: "#000000",
      valid: () => true,
    });
  } catch {
    return "";
  }

  const maxBarW = w - pad * 2;
  const barW = Math.min(barCanvas.width, maxBarW);
  const barH = barCanvas.height;
  const barX = x + (w - barW) / 2;
  const barY = midY + Math.round(midH * 0.12);
  ctx.drawImage(barCanvas, 0, 0, barCanvas.width, barH, barX, barY, barW, barH);

  ctx.font = `bold ${Math.round(4.6 * MM)}px ui-monospace, Menlo, monospace`;
  ctx.textAlign = "center";
  ctx.fillText(code, x + w / 2, midY + midH - Math.round(midH * 0.18));

  // Bottom row: Color | Size
  const botY = y + rowH + midH;
  ctx.strokeRect(x, botY, w, rowH);
  ctx.beginPath();
  ctx.moveTo(x + w / 2, botY);
  ctx.lineTo(x + w / 2, botY + rowH);
  ctx.stroke();

  ctx.font = `bold ${Math.round(5.2 * MM)}px Helvetica, Arial, sans-serif`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(clipText(ctx, color || "—", w / 2 - pad * 2), x + pad, botY + rowH / 2);
  ctx.fillText(clipText(ctx, size || "—", w / 2 - pad * 2), x + w / 2 + pad, botY + rowH / 2);

  return canvas.toDataURL("image/png");
}

function clipText(ctx, text, maxWidth) {
  const value = String(text || "");
  if (ctx.measureText(value).width <= maxWidth) return value;
  let out = value;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

/** Print CSS — fixed horizontal 40×30, no Landscape option required. */
export const BARCODE_LABEL_STYLES = `
  @page {
    size: 40mm 30mm;
    margin: 0;
  }
  * {
    box-sizing: border-box;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  html, body {
    margin: 0;
    padding: 0;
    width: 40mm;
    height: 30mm;
    background: #fff;
  }
  .sheet {
    width: 40mm;
    height: 30mm;
    margin: 0;
    padding: 0;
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
  .sheet img {
    display: block;
    width: 40mm;
    height: 30mm;
    max-width: 40mm;
    max-height: 30mm;
  }
`;

export function buildBarcodeLabelHtml({ brand, article, barcode, color, size }) {
  const png = renderBarcodeLabelPng({ brand, article, barcode, color, size });
  if (!png) return "";
  return `
    <div class="sheet">
      <img src="${png}" width="320" height="240" alt="${escapeHtml(barcodePrintValue(barcode))}" />
    </div>
  `;
}

/** Print horizontal 40×30mm stickers (orientation baked into the image). */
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
    title: "Barcode 40x30",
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
    title: "Barcode 40x30",
    styles: BARCODE_LABEL_STYLES,
    bodyHtml: labels.join(""),
  });
  return true;
}
