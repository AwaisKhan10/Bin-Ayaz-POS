import { BRAND } from "@/config/brand";
import { changeDue } from "@/lib/calculations";
import { formatMoney } from "@/lib/currency";
import { formatDate, formatTime } from "@/lib/format";
import { itemOriginalPrice, itemSellingAmount, saleRefundedTotal } from "@/lib/sales";
import { RECEIPT_POLICY_UR } from "@/lib/receipt-policy";
import { barcodePngDataUrl } from "@/lib/barcode-svg";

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
 * Standalone receipt HTML for print popup.
 * style "thermal" = 80mm roll; style "a4" = POS / normal A4 printer.
 */
export function buildThermalReceiptDocument(sale, settings, labels, style = "thermal") {
  const isThermal = style !== "a4";
  const currency = settings.currency || "PKR";
  const change = changeDue(sale.grandTotal, sale.cashReceived);
  const showOriginal = sale.showOriginalPrice === true;
  const logoSrc = abs((isThermal ? BRAND.thermalLogoSrc : BRAND.logoSrc) || BRAND.logoSrc);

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
  const invoiceBarcode = barcodePngDataUrl(sale.invoiceNumber, { height: 42, width: 1.35 });
  const barcodeHtml = invoiceBarcode
    ? `<div class="barcode-wrap center">
        <img class="invoice-barcode" src="${esc(invoiceBarcode)}" alt="${esc(sale.invoiceNumber)}" />
        <div class="barcode-caption">${esc(sale.invoiceNumber)}</div>
      </div>`
    : "";

  const policyHtml = RECEIPT_POLICY_UR.map(
    (line) => `<div class="policy-line">• ${esc(line)}</div>`
  ).join("");

  const pageCss = isThermal
    ? `
    @page { size: 80mm auto; margin: 0; }
    html, body { width: 80mm; min-width: 80mm; }
    .slip { width: 76mm; max-width: 76mm; padding: 3mm 2mm 10mm; font-size: 13px; }
    .logo { width: 52mm; }
    .addr, .phone { font-size: 11px; }
    .contact { font-size: 12px; }
    .muted { font-size: 12px; }
    .total { font-size: 17px; }
    .policy { font-size: 15px; }`
    : `
    @page { size: A4 portrait; margin: 12mm; }
    html, body { width: auto; min-width: 0; }
    .slip { width: 100%; max-width: 180mm; padding: 0 0 12mm; font-size: 14px; }
    .logo { width: 70mm; }
    .addr, .phone { font-size: 12px; }
    .contact { font-size: 13px; }
    .muted { font-size: 13px; }
    .total { font-size: 20px; }
    .policy { font-size: 16px; }`;

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${esc(sale.invoiceNumber || "Receipt")}</title>
  <style>
    * {
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #fff;
      color: #000;
      font-family: Helvetica, Arial, sans-serif;
    }
    .slip {
      margin: 0 auto;
      box-sizing: border-box;
      line-height: 1.4;
    }
    .center { text-align: center; }
    .logo {
      display: block;
      max-width: 100%;
      height: auto;
      margin: 0 auto 2mm;
      background: #fff;
    }
    .addr, .phone { margin: 1px 0 0; }
    .contacts { margin-top: 1.5mm; }
    .contact { margin: 0.6mm 0; font-weight: 700; letter-spacing: 0.2px; }
    .contact span { font-weight: 400; }
    .barcode-wrap { margin: 2mm 0 1.5mm; }
    .invoice-barcode {
      display: block;
      margin: 0 auto;
      width: 62mm;
      max-width: 100%;
      height: 12mm;
      object-fit: fill;
      background: #fff;
    }
    .barcode-caption { font-size: 11px; margin-top: 1mm; letter-spacing: 0.4px; }
    .line { border-top: 1px dashed #000; margin: 3mm 0; }
    .thick { border-top: 2px solid #000; margin: 2mm 0; }
    .item { padding: 2mm 0; border-bottom: 1px dashed #000; }
    .row { display: flex; justify-content: space-between; gap: 4px; margin-top: 1px; }
    .bold { font-weight: 700; }
    .total { font-weight: 700; margin-top: 2mm; }
    .policy {
      margin-top: 3mm;
      direction: rtl;
      text-align: right;
      line-height: 1.55;
    }
    .policy-line { margin: 1.2mm 0; }
    ${pageCss}
  </style>
</head>
<body>
  <div class="slip">
    ${
      settings.receiptShowLogo !== false
        ? `<img class="logo" src="${esc(logoSrc)}" alt="${esc(BRAND.logoAlt)}" />`
        : ""
    }
    <p class="addr center">${esc(BRAND.address)}</p>
    <p class="phone center">${esc(BRAND.phone)}</p>
    ${
      (BRAND.contacts || []).length
        ? `<div class="contacts center">${(BRAND.contacts || [])
            .map(
              (contact) =>
                `<p class="contact">${esc(contact.name)}<span> · </span>${esc(contact.phone)}</p>`
            )
            .join("")}</div>`
        : ""
    }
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
    <div class="line"></div>
    ${barcodeHtml}
    <div class="policy">${policyHtml}</div>
  </div>
</body>
</html>`;
}
