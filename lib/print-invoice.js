const STYLE_ID = "pos-print-page-size";

function pageCss(style) {
  if (style === "thermal") {
    return `@media print { @page { size: 80mm auto; margin: 0; } }`;
  }
  return `@media print { @page { size: A4 portrait; margin: 10mm; } }`;
}

export function printInvoice(style = "a4") {
  if (typeof document === "undefined") return;
  document.getElementById(STYLE_ID)?.remove();
  const el = document.createElement("style");
  el.id = STYLE_ID;
  el.textContent = pageCss(style);
  document.head.appendChild(el);
  const cleanup = () => {
    el.remove();
    window.removeEventListener("afterprint", cleanup);
  };
  window.addEventListener("afterprint", cleanup);
  window.print();
}
