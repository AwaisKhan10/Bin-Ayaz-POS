/**
 * Print helpers — barcode labels and 80mm receipts stay separate.
 * Label print keeps the window open until afterprint (early close = blank stickers).
 */

function openPrintWindow(html, { width, height, waitImages = false } = {}) {
  if (typeof window === "undefined") return;

  const win = window.open("", "_blank", `width=${width},height=${height}`);
  if (!win) {
    printViaIframe(html, { width, height, waitImages });
    return;
  }

  try {
    win.document.open();
    win.document.write(html);
    win.document.close();
  } catch {
    try {
      win.close();
    } catch {
      /* ignore */
    }
    printViaIframe(html, { width, height, waitImages });
    return;
  }

  const run = () => {
    const ready = waitImages ? waitForImages(win.document) : Promise.resolve();
    ready.then(() => {
      window.setTimeout(() => {
        try {
          win.focus();
          win.print();
        } finally {
          // Keep window until dialog finishes — early close blanks 4BARCODE jobs.
          const close = () => {
            window.setTimeout(() => {
              try {
                win.close();
              } catch {
                /* ignore */
              }
            }, 500);
          };
          win.addEventListener("afterprint", close, { once: true });
          window.setTimeout(close, 120_000);
        }
      }, 250);
    });
  };

  if (win.document.readyState === "complete") run();
  else win.onload = run;
}

function printViaIframe(html, { width = 480, height = 360, waitImages = false } = {}) {
  const iframe = document.createElement("iframe");
  iframe.setAttribute("title", "print");
  Object.assign(iframe.style, {
    position: "fixed",
    left: "-10000px",
    top: "0",
    width: `${width}px`,
    height: `${height}px`,
    border: "0",
    opacity: "1",
    visibility: "visible",
    pointerEvents: "none",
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

  const cleanup = () => window.setTimeout(() => iframe.remove(), 2000);
  const ready = waitImages ? waitForImages(doc) : Promise.resolve();
  ready.then(() => {
    window.setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        iframe.contentWindow?.addEventListener("afterprint", cleanup, { once: true });
        window.setTimeout(cleanup, 120_000);
      }
    }, 250);
  });
}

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
          window.setTimeout(resolve, 2000);
        })
    )
  );
}

/** Generic HTML document print. */
export function printHtmlDocument(html) {
  openPrintWindow(html, { width: 480, height: 720, waitImages: true });
}

/** 80mm sale receipt — same reliable popup path. */
export function printReceiptDocument(html) {
  openPrintWindow(html, { width: 360, height: 900, waitImages: true });
}

/**
 * 40×30 barcode sticker — same popup/afterprint path as receipt
 * (receipt already works on this machine; barcode must use it too).
 */
export function printBarcodeDocument(html) {
  openPrintWindow(html, { width: 420, height: 360, waitImages: true });
}

export function printHtml({ title = "Print", styles = "", bodyHtml }) {
  printHtmlDocument(
    `<!DOCTYPE html><html><head><meta charset="utf-8" /><title>${title}</title><style>${styles}</style></head><body>${bodyHtml}</body></html>`
  );
}
