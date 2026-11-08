"use client";

import { useMemo } from "react";
import { BRAND } from "@/config/brand";
import { formatMoney } from "@/lib/currency";
import { formatDate, formatTime } from "@/lib/format";
import { changeDue } from "@/lib/calculations";
import { itemOriginalPrice, itemSellingAmount, saleRefundedTotal } from "@/lib/sales";
import { useI18n } from "@/i18n/provider";
import { useSettingsStore } from "@/store/settings.store";
import { RECEIPT_POLICY_UR } from "@/lib/receipt-policy";
import { barcodePngDataUrl } from "@/lib/barcode-svg";

/** Single project-wide 80mm thermal receipt (view / print / download). */
export function ReceiptDocument({ sale, style = "thermal", id = "invoice-print" }) {
  const { t } = useI18n();
  const settings = useSettingsStore((s) => s.settings);
  void style;

  const invoiceBarcode = useMemo(
    () => (sale?.invoiceNumber ? barcodePngDataUrl(sale.invoiceNumber, { height: 42, width: 1.35 }) : ""),
    [sale?.invoiceNumber]
  );

  if (!sale) return null;

  const change = changeDue(sale.grandTotal, sale.cashReceived);
  const currency = settings.currency;
  const showOriginal = sale.showOriginalPrice === true;
  const ink = "#000000";
  const dash = "1px dashed #000000";
  const leftPad = Math.min(12, Math.max(0, Number(settings.receiptLeftMargin) || 0));
  const feedMm = Math.min(16, Math.max(4, (Number(settings.receiptFeedLines) || 3) * 2));
  const padLeftMm = leftPad * 0.9;

  return (
    <div
      id={id}
      data-receipt="thermal"
      className="thermal-print-root"
      style={{
        width: "72mm",
        maxWidth: "72mm",
        margin: "0 auto",
        padding: `2mm 2mm ${feedMm}mm`,
        paddingLeft: `${2 + padLeftMm}mm`,
        boxSizing: "border-box",
        background: "#ffffff",
        color: ink,
        fontFamily: "Helvetica, Arial, sans-serif",
        fontSize: 12,
        lineHeight: 1.35,
      }}
    >
      {settings.receiptShowLogo ? (
        <img
          src={BRAND.thermalLogoSrc || BRAND.logoSrc}
          alt={BRAND.logoAlt}
          style={{
            display: "block",
            margin: "0 auto 2mm",
            width: "48mm",
            maxWidth: "100%",
            height: "auto",
            background: "#ffffff",
          }}
        />
      ) : null}
      <p style={{ margin: "2px 0 0", textAlign: "center", fontSize: 10 }}>{BRAND.address}</p>
      <p style={{ margin: "1px 0 0", textAlign: "center", fontSize: 10 }}>{BRAND.phone}</p>
      {(BRAND.contacts || []).length ? (
        <div style={{ marginTop: 4, textAlign: "center" }}>
          {(BRAND.contacts || []).map((contact) => (
            <p
              key={`${contact.name}-${contact.phone}`}
              style={{ margin: "1px 0", fontSize: 11, fontWeight: 700, letterSpacing: 0.2 }}
            >
              {contact.name}
              <span style={{ fontWeight: 400 }}> · </span>
              {contact.phone}
            </p>
          ))}
        </div>
      ) : null}
      <div style={{ borderTop: dash, margin: "3mm 0" }} />
      <p style={{ margin: "0 0 2px" }}>
        {t("invoice.number")}: <strong>{sale.invoiceNumber}</strong>
      </p>
      {invoiceBarcode ? (
        <div style={{ margin: "2mm 0 1mm", textAlign: "center" }}>
          <img
            src={invoiceBarcode}
            alt={sale.invoiceNumber}
            style={{ display: "block", margin: "0 auto", width: "62mm", maxWidth: "100%", height: "12mm" }}
          />
          <div style={{ fontSize: 10, marginTop: 2, letterSpacing: 0.5 }}>{sale.invoiceNumber}</div>
        </div>
      ) : null}
      <p style={{ margin: "0 0 2px" }}>
        {t("sales.date")}: {formatDate(sale.createdAt)} {formatTime(sale.createdAt)}
      </p>
      <p style={{ margin: "0 0 2px" }}>
        {t("invoice.billedBy")}: {sale.cashier?.name ?? "-"}
      </p>
      <p style={{ margin: "0 0 2px" }}>
        {t("invoice.servedBy")}: {sale.salesman?.name ?? "-"}
        {sale.salesman?.code || sale.salesmanCode ? ` (${sale.salesman?.code || sale.salesmanCode})` : ""}
      </p>
      <div style={{ borderTop: dash, margin: "2mm 0 0" }} />
      {(sale.items || []).map((item, idx) => (
        <div key={`${item.productId}-${idx}`} style={{ borderBottom: dash, padding: "2mm 0" }}>
          <div style={{ fontWeight: 700 }}>{item.name}</div>
          <div style={{ fontSize: 11 }}>
            {[item.articleNumber, item.color, item.size].filter(Boolean).join(" · ")}
          </div>
          {showOriginal ? (
            <div style={{ fontSize: 11 }}>
              {t("sales.originalPrice")} {formatMoney(itemOriginalPrice(item), currency)} ·{" "}
              {t("sales.sellingPrice")} {formatMoney(item.unitPrice, currency)}
            </div>
          ) : null}
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span>
              {item.quantity} x {formatMoney(item.unitPrice, currency)}
            </span>
            <span style={{ fontWeight: 700 }}>{formatMoney(itemSellingAmount(item), currency)}</span>
          </div>
          {item.returnedQty ? (
            <div style={{ fontSize: 11, fontWeight: 700 }}>
              {t("sales.returned")}: {item.returnedQty}
            </div>
          ) : null}
        </div>
      ))}
      <div style={{ borderTop: `2px solid ${ink}`, marginTop: 4, paddingTop: 6 }}>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 2 }}>
          <span>{t("pos.subtotal")}</span>
          <span>{formatMoney(sale.itemsSubtotal, currency)}</span>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 2 }}>
          <span>{t("pos.discount")}</span>
          <span>{formatMoney(sale.totalDiscount, currency)}</span>
        </div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontSize: 16,
            fontWeight: 700,
            margin: "4px 0",
          }}
        >
          <span>{t("pos.grandTotal")}</span>
          <span>{formatMoney(sale.grandTotal, currency)}</span>
        </div>
        {saleRefundedTotal(sale) > 0 ? (
          <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700 }}>
            <span>{t("sales.refund")}</span>
            <span>{formatMoney(saleRefundedTotal(sale), currency)}</span>
          </div>
        ) : null}
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <span>{t("pos.payment")}</span>
          <span>{t(`pos.${sale.paymentMethod}`)}</span>
        </div>
        {sale.paymentMethod === "cash" ? (
          <>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span>{t("pos.cashReceived")}</span>
              <span>{formatMoney(sale.cashReceived, currency)}</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span>{t("pos.change")}</span>
              <span>{formatMoney(change, currency)}</span>
            </div>
          </>
        ) : null}
      </div>
      <div style={{ borderTop: dash, margin: "3mm 0 0", paddingTop: 6 }} />
      <div
        dir="rtl"
        style={{
          textAlign: "right",
          fontSize: 15,
          lineHeight: 1.55,
          marginTop: 2,
        }}
      >
        {RECEIPT_POLICY_UR.map((line) => (
          <div key={line} style={{ margin: "3px 0" }}>
            • {line}
          </div>
        ))}
      </div>
    </div>
  );
}
