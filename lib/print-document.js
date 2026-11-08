/**
 * Print helpers — receipts use a hidden iframe so Print / Ctrl+P
 * goes straight to the system dialog (no extra tab, no re-settings).
 */

function waitForImages(doc) {
  const images = [...(doc.images || [])];
  if (!images.length) return Promise.resolve();
  return Promise.all(
    images.map(
      (img) =>
        new Promise((resolve) => {
          if (img.complete && img.naturalWidth > 0) {
            resolve();
            return;
          }
          img.onload = () => resolve();
          img.onerror = () => resolve();
          window.setTimeout(resolve, 1500);
        })
    )
  );
}

function printViaIframe(html, { width = 480, height = 360, waitImages = false } = {}) {
  if (typeof document === "undefined") return;

  const iframe = document.createElement("iframe");
  iframe.setAttribute("title", "print");
  // Keep iframe printable (opacity:0 makes Chrome preview blank).
  Object.assign(iframe.style, {
    position: "fixed",
    left: "0",
    top: "0",
    width: `${width}px`,
    height: `${height}px`,
    border: "0",
    opacity: "1",
    pointerEvents: "none",
    zIndex: "-1",
    clipPath: "inset(50%)",
  });
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc) {
    iframe.remove();
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  const cleanup = () => {
    window.setTimeout(() => {
      try {
        iframe.remove();
      } catch {
        /* ignore */
      }
    }, 1500);
  };

  const triggerPrint = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      iframe.contentWindow?.addEventListener("afterprint", cleanup, { once: true });
      window.setTimeout(cleanup, 120_000);
    }
  };

  const ready = waitImages ? waitForImages(doc) : Promise.resolve();
  ready.then(() => {
    // Settle layout, then print immediately (with Chrome --kiosk-printing = no dialog).
    window.setTimeout(triggerPrint, 50);
  });
}

function openPrintWindow(html, { width = 480, height = 360, waitImages = false } = {}) {
  if (typeof window === "undefined") return;

  // Prefer iframe first — no popup blocker, no second window to Ctrl+P in.
  printViaIframe(html, { width, height, waitImages });
}

/** Barcode labels (40×30 horizontal HTML). */
export function printHtmlDocument(html) {
  openPrintWindow(html, { width: 480, height: 360, waitImages: false });
}

/** Receipt print — one click → system print dialog. */
export function printReceiptDocument(html, { style = "thermal" } = {}) {
  if (style === "a4") {
    openPrintWindow(html, { width: 820, height: 1100, waitImages: true });
    return;
  }
  openPrintWindow(html, { width: 360, height: 900, waitImages: true });
}

export function printHtml({ title = "Print", styles = "", bodyHtml }) {
  printHtmlDocument(
    `<!DOCTYPE html><html><head><meta charset="utf-8" /><title>${title}</title><style>${styles}</style></head><body>${bodyHtml}</body></html>`
  );
}
