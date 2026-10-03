"use client";

import { BRAND } from "@/config/brand";
import { formatMoney } from "@/lib/currency";
import { formatDate, formatTime } from "@/lib/format";
import { changeDue } from "@/lib/calculations";
import { itemOriginalPrice, itemSellingAmount, saleRefundedTotal } from "@/lib/sales";
import { useI18n } from "@/i18n/provider";
import { useSettingsStore } from "@/store/settings.store";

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
    const thermalInk = "#000000";
    const thermalLine = "1px dashed #000000";
    return (
      <div
        id={id}
        data-receipt="thermal"
        style={{
          width: "72mm",
          maxWidth: "72mm",
          margin: "0 auto",
          padding: "3mm 2mm 8mm",
          boxSizing: "border-box",
          background: "#ffffff",
          color: thermalInk,
          fontFamily: "Helvetica, Arial, sans-serif",
          fontSize: 12,
          lineHeight: 1.35,
        }}
      >
        {settings.receiptShowLogo ? (
          <img
            src={BRAND.logoSrc}
            alt={BRAND.logoAlt}
            style={{
              display: "block",
              margin: "0 auto",
              width: "46mm",
              maxWidth: "100%",
              height: "auto",
              background: "#ffffff",
              filter: "invert(1) grayscale(1) contrast(1000%)",
              WebkitFilter: "invert(1) grayscale(1) contrast(1000%)",
            }}
          />
        ) : null}
        <p style={{ margin: "8px 0 0", textAlign: "center", fontWeight: 700, letterSpacing: "0.08em", color: thermalInk }}>
          {settings.companyName}
        </p>
        <div style={{ margin: "6px auto", height: 2, width: 48, background: thermalInk }} />
        <p style={{ margin: "10px 0 3px" }}>
          {t("invoice.number")}: <strong>{sale.invoiceNumber}</strong>
        </p>
        <p style={{ margin: "0 0 3px" }}>
          {t("sales.date")}: {formatDate(sale.createdAt)} {formatTime(sale.createdAt)}
        </p>
        <p style={{ margin: "0 0 3px" }}>
          {t("invoice.billedBy")}: {sale.cashier?.name ?? "-"}
        </p>
        <p style={{ margin: "0 0 8px" }}>
          {t("invoice.servedBy")}: {sale.salesman?.name ?? "-"}
          {sale.salesman?.code || sale.salesmanCode ? ` (${sale.salesman?.code || sale.salesmanCode})` : ""}
        </p>
        {(sale.items || []).map((item, idx) => (
          <div key={`${item.productId}-${idx}`} style={{ borderTop: thermalLine, padding: "6px 0" }}>
            <div>{item.name}</div>
            <div style={{ fontSize: 11, color: thermalInk }}>
              {item.articleNumber} · {item.color} · {item.size}
            </div>
            {showOriginal ? (
              <div style={{ fontSize: 11, color: thermalInk }}>
                {t("sales.originalPrice")} {formatMoney(itemOriginalPrice(item), currency)} · {t("sales.sellingPrice")} {formatMoney(item.unitPrice, currency)}
              </div>
            ) : null}
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span>
                {item.quantity} x {formatMoney(item.unitPrice, currency)}
              </span>
              <span>{formatMoney(itemSellingAmount(item), currency)}</span>
            </div>
            {item.returnedQty ? (
              <div style={{ fontSize: 11, color: thermalInk, fontWeight: 700 }}>
                {t("sales.returned")}: {item.returnedQty}
              </div>
            ) : null}
          </div>
        ))}
        <div style={{ borderTop: `2px solid ${thermalInk}`, marginTop: 6, paddingTop: 8, textAlign: "right" }}>
          <p style={{ margin: "0 0 4px" }}>
            {t("pos.subtotal")}: {formatMoney(sale.itemsSubtotal, currency)}
          </p>
          <p style={{ margin: "0 0 4px" }}>
            {t("pos.discount")}: {formatMoney(sale.totalDiscount, currency)}
          </p>
          <p style={{ margin: "8px 0 4px", fontSize: 16, fontWeight: 700 }}>
            {t("pos.grandTotal")}: {formatMoney(sale.grandTotal, currency)}
          </p>
          {saleRefundedTotal(sale) > 0 ? (
            <p style={{ margin: "0 0 4px", fontWeight: 700 }}>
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
        <p style={{ marginTop: 16, textAlign: "center", fontSize: 11, color: thermalInk }}>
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
