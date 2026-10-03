/**
 * Reliable print for thermal label printers.
 * - Never use opacity:0 (Chrome often prints a blank page)
 * - Prefer a real window (no "noopener" — that returns null)
 * - Fallback: off-screen iframe that stays paint-able (opacity 1)
 */
export function printHtmlDocument(html) {
  if (typeof window === "undefined") return;

  // Real window — most reliable for 4BARCODE / Seagull drivers
  const win = window.open("", "_blank", "width=480,height=360");
  if (win) {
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
      printViaIframe(html);
      return;
    }

    const run = () => {
      waitForImages(win.document).then(() => {
        window.setTimeout(() => {
          try {
            win.focus();
            win.print();
          } finally {
            window.setTimeout(() => {
              try {
                win.close();
              } catch {
                /* ignore */
              }
            }, 800);
          }
        }, 150);
      });
    };

    if (win.document.readyState === "complete") run();
    else win.onload = run;
    return;
  }

  printViaIframe(html);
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
          window.setTimeout(resolve, 1500);
        })
    )
  );
}

function printViaIframe(html) {
  const iframe = document.createElement("iframe");
  iframe.setAttribute("title", "print");
  // Keep opacity at 1 — invisible via off-screen position only.
  Object.assign(iframe.style, {
    position: "fixed",
    left: "-10000px",
    top: "0",
    width: "480px",
    height: "360px",
    border: "0",
    margin: "0",
    padding: "0",
    opacity: "1",
    visibility: "visible",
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
    }, 2000);
  };

  const run = () => {
    waitForImages(doc).then(() => {
      window.setTimeout(() => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } finally {
          cleanup();
        }
      }, 150);
    });
  };

  if (doc.readyState === "complete") run();
  else iframe.onload = run;
}

export function printHtml({ title = "Print", styles = "", bodyHtml }) {
  printHtmlDocument(
    `<!DOCTYPE html><html><head><meta charset="utf-8" /><title>${title}</title><style>${styles}</style></head><body>${bodyHtml}</body></html>`
  );
}
