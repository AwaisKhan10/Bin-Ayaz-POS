import JsBarcode from "jsbarcode";

function normalizeCode(value) {
  return String(value || "").trim();
}

const DEFAULTS = {
  format: "CODE128",
  height: 56,
  width: 1.5,
  displayValue: false,
  margin: 0,
  background: "#ffffff",
  lineColor: "#000000",
};

/**
 * Inline SVG markup for on-screen / HTML contexts.
 * Adds xmlns so standalone print documents render the SVG.
 */
export function barcodeSvgMarkup(value, options = {}) {
  if (typeof document === "undefined") return "";
  const code = normalizeCode(value);
  if (!code) return "";
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  try {
    JsBarcode(svg, code, {
      ...DEFAULTS,
      ...options,
      valid: () => true,
    });
  } catch {
    return "";
  }
  if (!svg.getAttribute("xmlns")) {
    svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  }
  // Avoid duplicate-id collisions when the same SVG is pasted N times.
  svg.removeAttribute("id");
  svg.querySelectorAll("[id]").forEach((node) => node.removeAttribute("id"));
  return svg.outerHTML;
}

/**
 * Print-safe barcode as PNG data-URL.
 * Thermal / Seagull drivers often skip inline SVG; <img src="data:image/png"> prints reliably.
 */
export function barcodePngDataUrl(value, options = {}) {
  if (typeof document === "undefined") return "";
  const code = normalizeCode(value);
  if (!code) return "";
  const canvas = document.createElement("canvas");
  try {
    JsBarcode(canvas, code, {
      ...DEFAULTS,
      height: options.height ?? 40,
      width: options.width ?? 1.6,
      displayValue: false,
      margin: 0,
      background: "#ffffff",
      lineColor: "#000000",
      format: options.format || "CODE128",
      valid: () => true,
    });
  } catch {
    return "";
  }
  if (!canvas.width || !canvas.height) return "";
  try {
    return canvas.toDataURL("image/png");
  } catch {
    return "";
  }
}
