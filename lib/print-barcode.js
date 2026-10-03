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

/** 40×30 mm card at 8 dots/mm — centered artwork as PNG (thermal-safe). */
const DPMM = 8;
const W = 40 * DPMM;
const H = 30 * DPMM;
const PAD = Math.round(1.8 * DPMM);

function clipText(ctx, text, maxWidth) {
  const value = String(text || "");
  if (ctx.measureText(value).width <= maxWidth) return value;
  let out = value;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

/** Draw one centered horizontal sticker → PNG data URL. */
export function renderBarcodeLabelPng({ brand, article, barcode, color, size }) {
  if (typeof document === "undefined") return "";
  const code = barcodePrintValue(barcode);
  if (!code) return "";

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);

  const x = PAD;
  const y = PAD;
  const w = W - PAD * 2;
  const h = H - PAD * 2;
  const rowH = Math.round(h * 0.2);
  const midH = h - rowH * 2;
  const gap = Math.round(0.6 * DPMM);

  ctx.strokeStyle = "#000000";
  ctx.fillStyle = "#000000";
  ctx.lineWidth = 2;

  // Top: Brand | Article
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, rowH - 1);
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y);
  ctx.lineTo(x + w / 2, y + rowH);
  ctx.stroke();

  ctx.font = `bold ${Math.round(5.6 * DPMM)}px Helvetica, Arial, sans-serif`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText(clipText(ctx, brand || BRAND.shortName, w / 2 - gap * 2), x + gap, y + rowH / 2);
  ctx.fillText(clipText(ctx, article || "", w / 2 - gap * 2), x + w / 2 + gap, y + rowH / 2);

  // Middle: barcode
  const midY = y + rowH;
  ctx.strokeRect(x + 0.5, midY + 0.5, w - 1, midH - 1);

  const barCanvas = document.createElement("canvas");
  try {
    JsBarcode(barCanvas, code, {
      format: "CODE128",
      height: Math.max(18, Math.round(midH * 0.52)),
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

  const maxBarW = w - gap * 2;
  const scale = Math.min(1, maxBarW / Math.max(1, barCanvas.width));
  const barW = Math.round(barCanvas.width * scale);
  const barH = Math.round(barCanvas.height * scale);
  const barX = x + Math.round((w - barW) / 2);
  const codeH = Math.round(5.2 * DPMM);
  const barY = midY + Math.round((midH - barH - codeH) / 2);
  ctx.drawImage(barCanvas, barX, barY, barW, barH);

  ctx.font = `bold ${Math.round(5 * DPMM)}px ui-monospace, Menlo, monospace`;
  ctx.textAlign = "center";
  ctx.fillText(code, x + w / 2, midY + midH - Math.round(2.8 * DPMM));

  // Bottom: Color | Size
  const botY = midY + midH;
  ctx.strokeRect(x + 0.5, botY + 0.5, w - 1, rowH - 1);
  ctx.beginPath();
  ctx.moveTo(x + w / 2, botY);
  ctx.lineTo(x + w / 2, botY + rowH);
  ctx.stroke();

  ctx.font = `bold ${Math.round(5.6 * DPMM)}px Helvetica, Arial, sans-serif`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(clipText(ctx, color || "—", w / 2 - gap * 2), x + gap, botY + rowH / 2);
  ctx.fillText(clipText(ctx, size || "—", w / 2 - gap * 2), x + w / 2 + gap, botY + rowH / 2);

  return canvas.toDataURL("image/png");
}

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
  }
`;

export function buildBarcodeLabelHtml(fields) {
  const png = renderBarcodeLabelPng(fields);
  if (!png) return "";
  const alt = escapeHtml(barcodePrintValue(fields.barcode));
  return `<div class="sheet"><img src="${png}" width="320" height="240" alt="${alt}" /></div>`;
}

function runPrint(labels) {
  if (!labels.length) return false;
  printHtml({
    title: "Barcode",
    styles: BARCODE_LABEL_STYLES,
    bodyHtml: labels.join(""),
  });
  return true;
}

/** One click → print dialog for centered 40×30 stickers. */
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
