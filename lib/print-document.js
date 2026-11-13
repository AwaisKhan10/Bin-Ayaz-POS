/**
 * Print helpers from the version that actually burned barcode stickers.
 * Keep window open until afterprint — early close = blank/wrong jobs.
 */

function openPrintWindow(
  html,
  { width = 480, height = 360, waitImages = false, printDelayMs = 50, imageWaitMs = 400 } = {}
) {
  if (typeof window === "undefined") return;

  // Never use "noopener" — Chrome returns null → blank print.
  const win = window.open("", "_blank", `width=${width},height=${height}`);
  if (!win) {
    printViaIframe(html, { width, height, waitImages, printDelayMs, imageWaitMs });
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
    printViaIframe(html, { width, height, waitImages, printDelayMs, imageWaitMs });
    return;
  }

  const run = () => {
    const ready = waitImages ? waitForImages(win.document, imageWaitMs) : Promise.resolve();
    ready.then(() => {
      window.setTimeout(() => {
        try {
          win.focus();
          win.print();
        } finally {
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
      }, printDelayMs);
    });
  };

  if (win.document.readyState === "complete") run();
  else win.onload = run;
}

function printViaIframe(
  html,
  { width = 480, height = 360, waitImages = false, printDelayMs = 50, imageWaitMs = 400 } = {}
) {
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
  const ready = waitImages ? waitForImages(doc, imageWaitMs) : Promise.resolve();
  ready.then(() => {
    window.setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        iframe.contentWindow?.addEventListener("afterprint", cleanup, { once: true });
        window.setTimeout(cleanup, 120_000);
      }
    }, printDelayMs);
  });
}

function waitForImages(doc, imageWaitMs = 400) {
  const images = [...(doc.images || [])];
  if (!images.length) return Promise.resolve();
  return Promise.all(
    images.map(
      (img) =>
        new Promise((resolve) => {
          // data: URLs (invoice barcode) are already complete — don't stall print.
          if (img.complete && img.naturalWidth > 0) {
            resolve();
            return;
          }
          img.onload = () => resolve();
          img.onerror = () => resolve();
          window.setTimeout(resolve, imageWaitMs);
        })
    )
  );
}

/** Barcode labels (40×30 horizontal HTML). */
export function printHtmlDocument(html) {
  openPrintWindow(html, { width: 480, height: 360, waitImages: false });
}

/** Receipt print — thermal popup is narrow; POS/A4 uses a wider window. */
export function printReceiptDocument(html, { style = "thermal" } = {}) {
  if (style === "a4") {
    openPrintWindow(html, {
      width: 820,
      height: 1100,
      waitImages: true,
      printDelayMs: 80,
      imageWaitMs: 600,
    });
    return;
  }
  // Thermal: invoice barcode is already embedded as data-URL; keep logo wait short.
  openPrintWindow(html, {
    width: 360,
    height: 900,
    waitImages: true,
    printDelayMs: 40,
    imageWaitMs: 300,
  });
}

export function printHtml({ title = "Print", styles = "", bodyHtml }) {
  printHtmlDocument(
    `<!DOCTYPE html><html><head><meta charset="utf-8" /><title>${title}</title><style>${styles}</style></head><body>${bodyHtml}</body></html>`
  );
}
