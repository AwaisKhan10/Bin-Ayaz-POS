"use client";

import { useLayoutEffect, useRef } from "react";
import JsBarcode from "jsbarcode";

function resolveFormat(code, preferred) {
  if (preferred && preferred !== "CODE128") return preferred;
  if (/^\d{13}$/.test(code) || /^\d{12}$/.test(code)) return "EAN13";
  if (/^\d{8}$/.test(code)) return "EAN8";
  return preferred || "CODE128";
}

export function BarcodeMark({
  value,
  format = "CODE128",
  height = 48,
  width = 1.6,
  displayValue = false,
  className,
  background = "#ffffff",
  lineColor = "#000000",
}) {
  const svgRef = useRef(null);
  const code = String(value || "").trim();

  useLayoutEffect(() => {
    if (!svgRef.current || !code) return;
    const resolved = resolveFormat(code, format);
    try {
      JsBarcode(svgRef.current, code, {
        format: resolved,
        height,
        width: resolved.startsWith("EAN") ? Math.max(width, 1.6) : width,
        displayValue,
        margin: 0,
        background,
        lineColor,
        valid: () => true,
      });
    } catch {
      try {
        JsBarcode(svgRef.current, code, {
          format: "CODE128",
          height,
          width,
          displayValue,
          margin: 0,
          background,
          lineColor,
          valid: () => true,
        });
      } catch {
        svgRef.current.innerHTML = "";
      }
    }
  }, [code, format, height, width, displayValue, background, lineColor]);

  if (!code) return null;
  return <svg ref={svgRef} className={className} role="img" aria-label={code} />;
}
