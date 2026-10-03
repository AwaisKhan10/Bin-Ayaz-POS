import { BRAND } from "@/config/brand";
import { changeDue } from "@/lib/calculations";
import { formatMoney } from "@/lib/currency";
import { formatDate, formatTime } from "@/lib/format";
import { itemOriginalPrice, itemSellingAmount, saleRefundedTotal } from "@/lib/sales";
import { barcodePrintValue } from "@/lib/barcode";
import { barcodeSvgMarkup } from "@/lib/barcode-svg";

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function abs(src) {
  if (!src || typeof window === "undefined") return src || "";
  if (/^(data:|blob:|https?:)/i.test(src)) return src;
  try {
    return new URL(src, window.location.origin).href;
  } catch {
    return src;
  }
}

/**
 * Build a standalone 80mm thermal receipt HTML document for SPEED-X SP-200U.
 * Printed in its own window so the app layout cannot shrink/blank the slip.
 */
export function buildThermalReceiptDocument(sale, settings, labels) {
  const currency = settings.currency || "PKR";
  const change = changeDue(sale.grandTotal, sale.cashReceived);
  const showOriginal = sale.showOriginalPrice === true;
  const logoSrc = abs(BRAND.thermalLogoSrc || BRAND.logoSrc);
  const invoiceCode = barcodePrintValue(sale.invoiceNumber);
  const barcodeHtml = invoiceCode ? barcodeSvgMarkup(invoiceCode, { height: 44, width: 1.4 }) : "";

  const items = (sale.items || [])
    .map((item) => {
      const meta = [item.articleNumber, item.color, item.size].filter(Boolean).join(" · ");
      const original = showOriginal
        ? `<div class="muted">${esc(labels.originalPrice)} ${esc(formatMoney(itemOriginalPrice(item), currency))} · ${esc(labels.sellingPrice)} ${esc(formatMoney(item.unitPrice, currency))}</div>`
        : "";
      const returned = item.returnedQty
        ? `<div class="bold">${esc(labels.returned)}: ${esc(item.returnedQty)}</div>`
        : "";
      return `
        <div class="item">
          <div class="bold">${esc(item.name)}</div>
          <div class="muted">${esc(meta)}</div>
          ${original}
          <div class="row">
            <span>${esc(item.quantity)} x ${esc(formatMoney(item.unitPrice, currency))}</span>
            <span class="bold">${esc(formatMoney(itemSellingAmount(item), currency))}</span>
          </div>
          ${returned}
        </div>`;
    })
    .join("");

  const cashBlock =
    sale.paymentMethod === "cash"
      ? `<div class="row"><span>${esc(labels.cashReceived)}</span><span>${esc(formatMoney(sale.cashReceived, currency))}</span></div>
         <div class="row"><span>${esc(labels.change)}</span><span>${esc(formatMoney(change, currency))}</span></div>`
      : "";

  const refund =
    saleRefundedTotal(sale) > 0
      ? `<div class="row bold"><span>${esc(labels.refund)}</span><span>${esc(formatMoney(saleRefundedTotal(sale), currency))}</span></div>`
      : "";

  const salesmanCode = sale.salesman?.code || sale.salesmanCode;
  const salesman = `${sale.salesman?.name ?? "-"}${salesmanCode ? ` (${salesmanCode})` : ""}`;

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${esc(sale.invoiceNumber || "Receipt")}</title>
  <style>
    /* Receipt ONLY — 80mm roll. Do not use barcode-label stock / 4BARCODE 40×30. */
    @page { size: 80mm auto; margin: 0; }
    * {
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
      margin: 0;
      padding: 0;
      width: 80mm;
      min-width: 80mm;
      background: #fff;
      color: #000;
      font-family: Helvetica, Arial, sans-serif;
    }
    .slip {
      width: 76mm;
      max-width: 76mm;
      margin: 0 auto;
      padding: 3mm 2mm 10mm;
      box-sizing: border-box;
      font-size: 13px;
      line-height: 1.4;
    }
    .center { text-align: center; }
    .logo {
      display: block;
      width: 52mm;
      max-width: 100%;
      height: auto;
      margin: 0 auto 2mm;
      background: #fff;
    }
    .shop {
      font-size: 15px;
      font-weight: 700;
      letter-spacing: 0.04em;
      margin: 0;
    }
    .addr, .phone { font-size: 11px; margin: 1px 0 0; }
    .line { border-top: 1px dashed #000; margin: 3mm 0; }
    .thick { border-top: 2px solid #000; margin: 2mm 0; }
    .item { padding: 2mm 0; border-bottom: 1px dashed #000; }
    .row { display: flex; justify-content: space-between; gap: 4px; margin-top: 1px; }
    .bold { font-weight: 700; }
    .muted { font-size: 12px; }
    .total { font-size: 17px; font-weight: 700; margin-top: 2mm; }
    .thanks { text-align: center; font-size: 12px; margin-top: 3mm; }
    .barcode { text-align: center; margin-top: 3mm; }
    .barcode svg { display: block; margin: 0 auto; max-width: 70mm; height: auto; }
    .code { font-family: ui-monospace, Menlo, monospace; font-size: 11px; margin-top: 1mm; }
  </style>
</head>
<body>
  <div class="slip">
    ${
      settings.receiptShowLogo !== false
        ? `<img class="logo" src="${esc(logoSrc)}" alt="${esc(BRAND.logoAlt)}" />`
        : ""
    }
    <p class="shop center">${esc(settings.companyName || BRAND.name)}</p>
    <p class="addr center">${esc(BRAND.address)}</p>
    <p class="phone center">${esc(BRAND.phone)}</p>
    <div class="line"></div>
    <div>${esc(labels.number)}: <span class="bold">${esc(sale.invoiceNumber)}</span></div>
    <div>${esc(labels.date)}: ${esc(formatDate(sale.createdAt))} ${esc(formatTime(sale.createdAt))}</div>
    <div>${esc(labels.billedBy)}: ${esc(sale.cashier?.name ?? "-")}</div>
    <div>${esc(labels.servedBy)}: ${esc(salesman)}</div>
    <div class="line"></div>
    ${items}
    <div class="thick"></div>
    <div class="row"><span>${esc(labels.subtotal)}</span><span>${esc(formatMoney(sale.itemsSubtotal, currency))}</span></div>
    <div class="row"><span>${esc(labels.discount)}</span><span>${esc(formatMoney(sale.totalDiscount, currency))}</span></div>
    <div class="row total"><span>${esc(labels.grandTotal)}</span><span>${esc(formatMoney(sale.grandTotal, currency))}</span></div>
    ${refund}
    <div class="row"><span>${esc(labels.payment)}</span><span>${esc(labels.paymentMethod || sale.paymentMethod)}</span></div>
    ${cashBlock}
    ${
      barcodeHtml
        ? `<div class="barcode">${barcodeHtml}<div class="code">${esc(sale.invoiceNumber)}</div></div>`
        : ""
    }
    <p class="thanks">${esc(settings.receiptFooter || labels.thanks)}</p>
  </div>
</body>
</html>`;
}
