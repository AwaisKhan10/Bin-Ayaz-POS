"use client";

import { BRAND } from "@/config/brand";
import { formatMoney } from "@/lib/currency";
import { formatDate, formatTime } from "@/lib/format";
import { changeDue } from "@/lib/calculations";
import { itemOriginalPrice, itemSellingAmount, saleRefundedTotal } from "@/lib/sales";
import { useI18n } from "@/i18n/provider";
import { useSettingsStore } from "@/store/settings.store";
import { BarcodeMark } from "@/components/barcode/barcode-mark";
import { barcodePrintValue } from "@/lib/barcode";

const INK = "#111111";
const MUTED = "#5c5c5c";
const LINE = "#d4d4d4";
const BRAND_GOLD = "#c4a035";
const REFUND = "#9b2c2c";

export function ReceiptDocument({ sale, style = "a4", id = "invoice-print" }) {
  const { t } = useI18n();
  const settings = useSettingsStore((s) => s.settings);
  if (!sale) return null;
  const thermal = style === "thermal";
  const change = changeDue(sale.grandTotal, sale.cashReceived);
  const currency = settings.currency;
  const showOriginal = sale.showOriginalPrice === true;

  if (thermal) {
    const ink = "#000000";
    const dash = "1px dashed #000000";
    const invoiceCode = barcodePrintValue(sale.invoiceNumber);
    return (
      <div
        id={id}
        data-receipt="thermal"
        className="thermal-print-root"
        style={{
          width: "72mm",
          maxWidth: "72mm",
          margin: "0 auto",
          padding: "2mm 2mm 6mm",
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
        <p style={{ margin: 0, textAlign: "center", fontWeight: 700, fontSize: 14, letterSpacing: "0.04em" }}>
          {settings.companyName || BRAND.name}
        </p>
        <p style={{ margin: "2px 0 0", textAlign: "center", fontSize: 10 }}>{BRAND.address}</p>
        <p style={{ margin: "1px 0 0", textAlign: "center", fontSize: 10 }}>{BRAND.phone}</p>
        <div style={{ borderTop: dash, margin: "3mm 0" }} />
        <p style={{ margin: "0 0 2px" }}>
          {t("invoice.number")}: <strong>{sale.invoiceNumber}</strong>
        </p>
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
            <div style={{ fontWeight: 600 }}>{item.name}</div>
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
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 16, fontWeight: 700, margin: "4px 0" }}>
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
        {invoiceCode ? (
          <div style={{ marginTop: 10, textAlign: "center" }}>
            <BarcodeMark value={invoiceCode} height={44} width={1.4} />
            <p style={{ margin: "4px 0 0", fontSize: 10, fontFamily: "ui-monospace, Menlo, monospace" }}>
              {sale.invoiceNumber}
            </p>
          </div>
        ) : null}
        <p style={{ marginTop: 10, textAlign: "center", fontSize: 11 }}>
          {settings.receiptFooter || t("invoice.thanks")}
        </p>
      </div>
    );
  }

  return (
    <div
      id={id}
      data-receipt="a4"
      style={{
        width: 794,
        margin: "0 auto",
        padding: "48px 56px 56px",
        background: "#ffffff",
        color: INK,
        fontFamily: "Helvetica, Arial, sans-serif",
        fontSize: 13,
        lineHeight: 1.45,
        boxSizing: "border-box",
      }}
    >
      <div style={{ textAlign: "center" }}>
        {settings.receiptShowLogo ? (
          <img
            src={BRAND.logoSrc}
            alt={BRAND.logoAlt}
            width={260}
            style={{ display: "block", margin: "0 auto" }}
          />
        ) : null}
        <p
          style={{
            margin: "16px 0 0",
            fontSize: 22,
            fontWeight: 700,
            letterSpacing: "0.08em",
          }}
        >
          {settings.companyName}
        </p>
        <p style={{ margin: "8px 0 0", fontSize: 12, color: MUTED }}>
          {BRAND.address}
          <br />
          {BRAND.phone} · {BRAND.email}
        </p>
        <div style={{ margin: "12px auto 0", height: 3, width: 88, background: BRAND_GOLD }} />
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: "6px 24px",
          marginTop: 28,
        }}
      >
        <p style={{ margin: 0 }}>
          {t("invoice.number")}: <strong>{sale.invoiceNumber}</strong>
        </p>
        <p style={{ margin: 0, textAlign: "right" }}>
          {t("sales.date")}: {formatDate(sale.createdAt)} {formatTime(sale.createdAt)}
        </p>
        <p style={{ margin: 0 }}>
          {t("invoice.billedBy")}: {sale.cashier?.name ?? "-"}
        </p>
        <p style={{ margin: 0, textAlign: "right" }}>
          {t("invoice.servedBy")}: {sale.salesman?.name ?? "-"}
          {sale.salesman?.code || sale.salesmanCode ? ` (${sale.salesman?.code || sale.salesmanCode})` : ""}
        </p>
      </div>

      <table
        style={{
          width: "100%",
          borderCollapse: "collapse",
          marginTop: 22,
          fontSize: 13,
        }}
      >
        <thead>
          <tr>
            {[
              t("pos.product"),
              t("pos.article"),
              t("invoice.qty"),
              ...(showOriginal ? [t("sales.originalPrice")] : []),
              t("sales.sellingPrice"),
              t("invoice.amount"),
            ].map((label, i, labels) => (
              <th
                key={label}
                style={{
                  textAlign: i === labels.length - 1 ? "right" : "left",
                  borderTop: `1px solid ${INK}`,
                  borderBottom: `1px solid ${INK}`,
                  padding: "8px 6px",
                  fontWeight: 700,
                }}
              >
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(sale.items || []).map((item, idx) => (
            <tr key={`${item.productId}-${idx}`}>
              <td style={{ padding: "10px 6px", borderBottom: `1px solid ${LINE}` }}>
                {item.image ? (
                  <img
                    src={item.image}
                    alt=""
                    width={40}
                    height={48}
                    style={{ objectFit: "cover", borderRadius: 4, display: "block", marginBottom: 4 }}
                  />
                ) : null}
                {item.name}
                <div style={{ fontSize: 11, color: MUTED }}>
                  {item.color} / {item.size}
                  {item.returnedQty ? ` · ${t("sales.returned")} ${item.returnedQty}` : ""}
                </div>
              </td>
              <td style={{ padding: "10px 6px", borderBottom: `1px solid ${LINE}` }}>{item.articleNumber}</td>
              <td style={{ padding: "10px 6px", borderBottom: `1px solid ${LINE}` }}>{item.quantity}</td>
              {showOriginal ? (
                <td style={{ padding: "10px 6px", borderBottom: `1px solid ${LINE}` }}>
                  {formatMoney(itemOriginalPrice(item), currency)}
                </td>
              ) : null}
              <td style={{ padding: "10px 6px", borderBottom: `1px solid ${LINE}` }}>
                {formatMoney(item.unitPrice, currency)}
              </td>
              <td
                style={{
                  padding: "10px 6px",
                  borderBottom: `1px solid ${LINE}`,
                  textAlign: "right",
                }}
              >
                {formatMoney(itemSellingAmount(item), currency)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div style={{ marginTop: 22, textAlign: "right" }}>
        <p style={{ margin: "0 0 4px" }}>
          {t("pos.subtotal")}: {formatMoney(sale.itemsSubtotal, currency)}
        </p>
        <p style={{ margin: "0 0 4px" }}>
          {t("pos.discount")}: {formatMoney(sale.totalDiscount, currency)}
        </p>
        {sale.tax > 0 ? (
          <p style={{ margin: "0 0 4px" }}>
            {t("pos.tax")}: {formatMoney(sale.tax, currency)}
          </p>
        ) : null}
        <p style={{ margin: "10px 0 6px", fontSize: 18, fontWeight: 700 }}>
          {t("pos.grandTotal")}: {formatMoney(sale.grandTotal, currency)}
        </p>
        {saleRefundedTotal(sale) > 0 ? (
          <p style={{ margin: "0 0 4px", color: REFUND }}>
            {t("sales.refund")}: {formatMoney(saleRefundedTotal(sale), currency)}
          </p>
        ) : null}
        <p style={{ margin: "0 0 4px" }}>
          {t("pos.payment")}: {t(`pos.${sale.paymentMethod}`)}
        </p>
        {sale.paymentMethod === "cash" ? (
          <>
            <p style={{ margin: "0 0 4px" }}>
              {t("pos.cashReceived")}: {formatMoney(sale.cashReceived, currency)}
            </p>
            <p style={{ margin: 0 }}>
              {t("pos.change")}: {formatMoney(change, currency)}
            </p>
          </>
        ) : null}
      </div>

      <p style={{ marginTop: 36, textAlign: "center", fontSize: 12, color: MUTED }}>
        {settings.receiptFooter || t("invoice.thanks")}
      </p>
    </div>
  );
}
