import JsBarcode from "jsbarcode";

function barcodeFormat(code, preferred) {
  if (preferred) return preferred;
  // Retail guns read EAN-13 most reliably for pure digit labels.
  if (/^\d{13}$/.test(code)) return "EAN13";
  if (/^\d{12}$/.test(code)) return "EAN13";
  if (/^\d{8}$/.test(code)) return "EAN8";
  return "CODE128";
}

function encodeValue(code, format) {
  if (format === "EAN13" && /^\d{12}$/.test(code)) {
    // JsBarcode accepts 12 digits and appends check digit; pass 13 when we already have it.
    return code;
  }
  return code;
}

/** SVG barcode markup with xmlns so it survives document.write / print. */
export function barcodeSvgMarkup(value, options = {}) {
  if (typeof document === "undefined") return "";
  const code = String(value || "").trim();
  if (!code) return "";
  const format = barcodeFormat(code, options.format);
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  try {
    JsBarcode(svg, encodeValue(code, format), {
      format,
      height: options.height ?? 56,
      width: options.width ?? (format.startsWith("EAN") ? 1.6 : 1.5),
      displayValue: false,
      margin: 0,
      background: "#ffffff",
      lineColor: "#000000",
      valid: () => true,
    });
  } catch {
    // Fallback to CODE128 if EAN rejects the value.
    try {
      JsBarcode(svg, code, {
        format: "CODE128",
        height: options.height ?? 56,
        width: options.width ?? 1.5,
        displayValue: false,
        margin: 0,
        background: "#ffffff",
        lineColor: "#000000",
        valid: () => true,
      });
    } catch {
      return "";
    }
  }
  return svg.outerHTML;
}

/** PNG data-URL barcode — backup when a driver skips SVG. */
export function barcodePngDataUrl(value, options = {}) {
  if (typeof document === "undefined") return "";
  const code = String(value || "").trim();
  if (!code) return "";
  const format = barcodeFormat(code, options.format);
  const canvas = document.createElement("canvas");
  try {
    JsBarcode(canvas, encodeValue(code, format), {
      format,
      height: options.height ?? 56,
      width: options.width ?? (format.startsWith("EAN") ? 1.6 : 1.5),
      displayValue: false,
      margin: 0,
      background: "#ffffff",
      lineColor: "#000000",
      valid: () => true,
    });
  } catch {
    try {
      JsBarcode(canvas, code, {
        format: "CODE128",
        height: options.height ?? 56,
        width: options.width ?? 1.5,
        displayValue: false,
        margin: 0,
        background: "#ffffff",
        lineColor: "#000000",
        valid: () => true,
      });
    } catch {
      return "";
    }
  }
  try {
    return canvas.toDataURL("image/png");
  } catch {
    return "";
  }
}
