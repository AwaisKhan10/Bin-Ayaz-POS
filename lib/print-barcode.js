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
 * Physical sticker (screenshot 3): 40mm wide × 30mm tall, landscape.
 * Roll printers often map CSS "width" along the feed, which turns a
 * 40×30 landscape page into portrait-on-roll (screenshot 1) and splits
 * one design across two labels.
 *
 * Fix: draw the horizontal artwork (screenshot 2), then bake a -90°
 * rotation into a 30×40 print image so it lands upright on one card.
 */
const DPMM = 8; // 203 DPI thermal
const ART_W_MM = 40;
const ART_H_MM = 30;
const ART_W = ART_W_MM * DPMM; // 320
const ART_H = ART_H_MM * DPMM; // 240
/** Content inset so everything stays inside one rounded sticker. */
const INSET = Math.round(2.2 * DPMM);

/** Draw the horizontal label art (what you read on the card). */
function drawLandscapeArtwork(ctx, { brand, article, code, color, size }) {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, ART_W, ART_H);

  const x = INSET;
  const y = INSET;
  const w = ART_W - INSET * 2;
  const h = ART_H - INSET * 2;
  const rowH = Math.round(h * 0.2);
  const midH = h - rowH * 2;
  const pad = Math.round(0.7 * DPMM);

  ctx.strokeStyle = "#000000";
  ctx.lineWidth = 2;
  ctx.fillStyle = "#000000";

  // Top: Brand | Article
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, rowH - 1);
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y);
  ctx.lineTo(x + w / 2, y + rowH);
  ctx.stroke();

  ctx.font = `bold ${Math.round(5.4 * DPMM)}px Helvetica, Arial, sans-serif`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText(clipText(ctx, brand || BRAND.shortName, w / 2 - pad * 2), x + pad, y + rowH / 2);
  ctx.fillText(clipText(ctx, article || "", w / 2 - pad * 2), x + w / 2 + pad, y + rowH / 2);

  // Middle: barcode
  const midY = y + rowH;
  ctx.strokeRect(x + 0.5, midY + 0.5, w - 1, midH - 1);

  const barCanvas = document.createElement("canvas");
  JsBarcode(barCanvas, code, {
    format: "CODE128",
    height: Math.max(16, Math.round(midH * 0.5)),
    width: 1.35,
    displayValue: false,
    margin: 0,
    background: "#ffffff",
    lineColor: "#000000",
    valid: () => true,
  });

  const maxBarW = w - pad * 2;
  const scale = Math.min(1, maxBarW / barCanvas.width);
  const barW = Math.round(barCanvas.width * scale);
  const barH = Math.round(barCanvas.height * scale);
  const barX = x + Math.round((w - barW) / 2);
  const barY = midY + Math.round((midH - barH - Math.round(5.2 * DPMM)) / 2);
  ctx.drawImage(barCanvas, barX, barY, barW, barH);

  ctx.font = `bold ${Math.round(4.8 * DPMM)}px ui-monospace, Menlo, monospace`;
  ctx.textAlign = "center";
  ctx.fillText(code, x + w / 2, midY + midH - Math.round(3.2 * DPMM));

  // Bottom: Color | Size
  const botY = midY + midH;
  ctx.strokeRect(x + 0.5, botY + 0.5, w - 1, rowH - 1);
  ctx.beginPath();
  ctx.moveTo(x + w / 2, botY);
  ctx.lineTo(x + w / 2, botY + rowH);
  ctx.stroke();

  ctx.font = `bold ${Math.round(5.4 * DPMM)}px Helvetica, Arial, sans-serif`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(clipText(ctx, color || "—", w / 2 - pad * 2), x + pad, botY + rowH / 2);
  ctx.fillText(clipText(ctx, size || "—", w / 2 - pad * 2), x + w / 2 + pad, botY + rowH / 2);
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

/**
 * Horizontal preview image (screen / what the sticker should look like).
 */
export function renderBarcodeLabelPng(fields) {
  if (typeof document === "undefined") return "";
  const code = barcodePrintValue(fields.barcode);
  if (!code) return "";

  const canvas = document.createElement("canvas");
  canvas.width = ART_W;
  canvas.height = ART_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  try {
    drawLandscapeArtwork(ctx, {
      brand: fields.brand,
      article: fields.article,
      code,
      color: fields.color,
      size: fields.size,
    });
  } catch {
    return "";
  }
  return canvas.toDataURL("image/png");
}

/**
 * Print image: landscape art rotated -90° into 30×40 so the roll printer
 * places a full horizontal sticker on one physical card.
 */
export function renderBarcodeLabelPrintPng(fields) {
  if (typeof document === "undefined") return "";
  const code = barcodePrintValue(fields.barcode);
  if (!code) return "";

  const art = document.createElement("canvas");
  art.width = ART_W;
  art.height = ART_H;
  const artCtx = art.getContext("2d");
  if (!artCtx) return "";

  try {
    drawLandscapeArtwork(artCtx, {
      brand: fields.brand,
      article: fields.article,
      code,
      color: fields.color,
      size: fields.size,
    });
  } catch {
    return "";
  }

  // Print canvas = 30mm × 40mm (portrait page for roll feed)
  const print = document.createElement("canvas");
  print.width = ART_H; // 240 = 30mm
  print.height = ART_W; // 320 = 40mm
  const ctx = print.getContext("2d");
  if (!ctx) return "";

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, print.width, print.height);

  // -90° so landscape width (40mm) maps to page height (along / across correctly on roll)
  ctx.translate(0, print.height);
  ctx.rotate(-Math.PI / 2);
  ctx.drawImage(art, 0, 0);

  return print.toDataURL("image/png");
}

/** @page matches the rotated print bitmap (30mm × 40mm). */
export const BARCODE_LABEL_STYLES = `
  @page {
    size: 30mm 40mm;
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
    width: 30mm;
    height: 40mm;
    background: #fff;
  }
  .sheet {
    width: 30mm;
    height: 40mm;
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
    width: 30mm;
    height: 40mm;
    max-width: 30mm;
    max-height: 40mm;
  }
`;

export function buildBarcodeLabelHtml({ brand, article, barcode, color, size }) {
  const png = renderBarcodeLabelPrintPng({ brand, article, barcode, color, size });
  if (!png) return "";
  return `
    <div class="sheet">
      <img src="${png}" width="240" height="320" alt="${escapeHtml(barcodePrintValue(barcode))}" />
    </div>
  `;
}

function collectLabelHtml(entries, copies) {
  const labels = [];
  entries.forEach((entry) => {
    const html = buildBarcodeLabelHtml(entry);
    if (!html) return;
    const count = Math.max(1, Math.min(100, Number(copies) || 1));
    for (let i = 0; i < count; i += 1) labels.push(html);
  });
  return labels;
}

/** Print one horizontal sticker per physical card. */
export function printProductBarcodes(products, { copies = 1, color, size, barcode } = {}) {
  const list = (Array.isArray(products) ? products : [products]).filter(Boolean);
  if (!list.length) return false;

  const entries = list
    .map((product) => {
      const code = barcodePrintValue(barcode) || productScanCode(product);
      if (!code) return null;
      return {
        brand: BRAND.shortName,
        article: product.articleNumber || product.name,
        barcode: code,
        color: color ?? product.color,
        size: size ?? product.size,
      };
    })
    .filter(Boolean);

  const labels = collectLabelHtml(entries, copies);
  if (!labels.length) return false;
  printHtml({
    title: "Barcode label",
    styles: BARCODE_LABEL_STYLES,
    bodyHtml: labels.join(""),
  });
  return true;
}

export function printBarcodeLabels(entries, { copies = 1 } = {}) {
  const list = (Array.isArray(entries) ? entries : [entries]).filter(Boolean);
  if (!list.length) return false;
  const labels = collectLabelHtml(list, copies);
  if (!labels.length) return false;
  printHtml({
    title: "Barcode label",
    styles: BARCODE_LABEL_STYLES,
    bodyHtml: labels.join(""),
  });
  return true;
}
