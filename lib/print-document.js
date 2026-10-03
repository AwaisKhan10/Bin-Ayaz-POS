/**
 * Print HTML with a real-sized off-screen iframe.
 * Avoids blank/white thermal pages from 0×0 iframes and noopener popups
 * (window.open with "noopener" returns null → broken fallback).
 */
export function printHtmlDocument(html) {
  if (typeof window === "undefined") return;

  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  iframe.setAttribute("title", "print");
  Object.assign(iframe.style, {
    position: "fixed",
    left: "0",
    top: "0",
    width: "400px",
    height: "300px",
    border: "0",
    margin: "0",
    padding: "0",
    opacity: "0",
    pointerEvents: "none",
    zIndex: "-1",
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

  const runPrint = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      cleanup();
    }
  };

  const waitForAssets = () => {
    const images = [...doc.images];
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
            window.setTimeout(resolve, 1200);
          })
      )
    );
  };

  const start = () => {
    void waitForAssets().then(() => {
      // Let the layout settle so thermal drivers get real ink, not a blank page.
      window.requestAnimationFrame(() => {
        window.setTimeout(runPrint, 80);
      });
    });
  };

  if (doc.readyState === "complete") start();
  else iframe.onload = start;
}

export function printHtml({ title = "Print", styles = "", bodyHtml }) {
  printHtmlDocument(
    `<!DOCTYPE html><html><head><meta charset="utf-8" /><title>${title}</title><style>${styles}</style></head><body>${bodyHtml}</body></html>`
  );
}
