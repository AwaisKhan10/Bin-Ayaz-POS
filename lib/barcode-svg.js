import JsBarcode from "jsbarcode";

export function barcodeSvgMarkup(value, options = {}) {
  if (typeof document === "undefined") return "";
  const code = String(value || "").trim();
  if (!code) return "";
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  try {
    JsBarcode(svg, code, {
      format: options.format || "CODE128",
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
  return svg.outerHTML;
}
