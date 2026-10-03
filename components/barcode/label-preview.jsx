"use client";

import { BRAND } from "@/config/brand";
import { BarcodeMark } from "@/components/barcode/barcode-mark";
import { barcodePrintValue } from "@/lib/barcode";

/** On-screen preview of the 40mm × 30mm shop barcode sticker. */
export function BarcodeLabelPreview({
  brand = BRAND.shortName,
  article = "",
  barcode = "",
  color = "",
  size = "",
  className = "",
}) {
  const code = barcodePrintValue(barcode);
  return (
    <div
      className={className}
      style={{
        width: 160,
        height: 120,
        boxSizing: "border-box",
        padding: 4,
        background: "#fff",
        color: "#000",
        border: "1px solid #d4d4d4",
        display: "flex",
        flexDirection: "column",
        fontFamily: "Helvetica, Arial, sans-serif",
      }}
    >
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          border: "1px solid #000",
          flex: "0 0 auto",
        }}
      >
        <div style={cellStyle}>{brand || BRAND.shortName}</div>
        <div style={{ ...cellStyle, borderLeft: "1px solid #000" }}>{article || "—"}</div>
      </div>
      <div
        style={{
          flex: "1 1 auto",
          minHeight: 0,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          borderLeft: "1px solid #000",
          borderRight: "1px solid #000",
          padding: "2px 4px",
        }}
      >
        {code ? (
          <>
            <BarcodeMark value={code} height={36} width={1.1} />
            <div style={{ marginTop: 2, fontSize: 10, fontFamily: "ui-monospace, Menlo, monospace", fontWeight: 700 }}>
              {code}
            </div>
          </>
        ) : (
          <div style={{ fontSize: 10, color: "#666" }}>Barcode</div>
        )}
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          border: "1px solid #000",
          flex: "0 0 auto",
        }}
      >
        <div style={cellStyle}>{color || "—"}</div>
        <div style={{ ...cellStyle, borderLeft: "1px solid #000" }}>{size || "—"}</div>
      </div>
    </div>
  );
}

const cellStyle = {
  padding: "3px 4px",
  fontSize: 10,
  fontWeight: 700,
  lineHeight: 1.15,
  overflow: "hidden",
  whiteSpace: "nowrap",
  textOverflow: "ellipsis",
};
