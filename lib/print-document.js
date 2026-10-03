/**
 * Shared print helpers.
 * Receipts and barcode labels MUST use different page sizes — never mix them.
 */

function openPrintWindow(html, { width = 480, height = 720, waitImages = true } = {}) {
  if (typeof window === "undefined") return;

  // Do not use "noopener" — Chrome returns null and jobs go blank.
  const win = window.open("", "_blank", `width=${width},height=${height}`);
  if (!win) {
    printViaIframe(html, { waitImages });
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
    printViaIframe(html, { waitImages });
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
          const close = () => {
            window.setTimeout(() => {
              try {
                win.close();
              } catch {
                /* ignore */
              }
            }, 400);
          };
          win.addEventListener("afterprint", close, { once: true });
          window.setTimeout(close, 180_000);
        }
      }, 300);
    });
  };

  if (win.document.readyState === "complete") run();
  else win.onload = run;
}

function printViaIframe(html, { waitImages = true } = {}) {
  const iframe = document.createElement("iframe");
  iframe.setAttribute("title", "print");
  Object.assign(iframe.style, {
    position: "fixed",
    left: "-10000px",
    top: "0",
    width: "480px",
    height: "720px",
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

  const cleanup = () => {
    window.setTimeout(() => {
      try {
        iframe.remove();
      } catch {
        /* ignore */
      }
    }, 2000);
  };

  const ready = waitImages ? waitForImages(doc) : Promise.resolve();
  ready.then(() => {
    window.setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        iframe.contentWindow?.addEventListener("afterprint", cleanup, { once: true });
        window.setTimeout(cleanup, 180_000);
      }
    }, 300);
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

/** Generic HTML print (barcode labels use this via printHtml). */
export function printHtmlDocument(html, options) {
  openPrintWindow(html, options);
}

/** 80mm thermal receipt — tall window, wait for logo. */
export function printReceiptDocument(html) {
  openPrintWindow(html, { width: 360, height: 900, waitImages: true });
}

/** 40×30 mm barcode sticker. */
export function printLabelDocument(html) {
  openPrintWindow(html, { width: 420, height: 340, waitImages: false });
}

export function printHtml({ title = "Print", styles = "", bodyHtml }) {
  const body = bodyHtml && String(bodyHtml).trim() ? bodyHtml : "<p style='color:#000'>Empty print</p>";
  printLabelDocument(
    `<!DOCTYPE html><html><head><meta charset="utf-8" /><title>${title}</title><style>${styles}</style></head><body>${body}</body></html>`
  );
}
