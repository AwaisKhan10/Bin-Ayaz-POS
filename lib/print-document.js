/**
 * Print HTML for thermal / label printers.
 *
 * Root-cause fixes vs previous versions:
 * - Never opacity:0 (Chrome prints blank pages)
 * - Never window.open(..., "noopener") (returns null → broken path)
 * - Wait for EVERY <img> to decode before window.print()
 * - Close only on afterprint (or long fallback) so the spooler gets ink
 */
function waitForImages(doc) {
  const images = [...(doc.images || [])];
  if (!images.length) return Promise.resolve();

  return Promise.all(
    images.map(
      (img) =>
        new Promise((resolve) => {
          const done = () => resolve();
          if (img.complete && img.naturalWidth > 0) {
            if (typeof img.decode === "function") {
              img.decode().then(done).catch(done);
            } else {
              done();
            }
            return;
          }
          img.onload = () => {
            if (typeof img.decode === "function") {
              img.decode().then(done).catch(done);
            } else {
              done();
            }
          };
          img.onerror = done;
          window.setTimeout(done, 2500);
        })
    )
  );
}

function settleAndPrint(targetWindow, doc, { closeAfter = false } = {}) {
  return waitForImages(doc).then(
    () =>
      new Promise((resolve) => {
        // Two frames so layout + image paint are committed before print.
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => {
            window.setTimeout(() => {
              const finish = () => {
                if (closeAfter) {
                  window.setTimeout(() => {
                    try {
                      targetWindow.close();
                    } catch {
                      /* ignore */
                    }
                  }, 300);
                }
                resolve();
              };

              try {
                targetWindow.addEventListener?.("afterprint", finish, { once: true });
                targetWindow.focus();
                targetWindow.print();
                // Fallback if afterprint never fires (some drivers).
                window.setTimeout(finish, 60_000);
              } catch {
                finish();
              }
            }, 200);
          });
        });
      })
  );
}

function printViaIframe(html) {
  const iframe = document.createElement("iframe");
  iframe.setAttribute("title", "print-frame");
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

  const start = () => {
    void settleAndPrint(iframe.contentWindow, doc, { closeAfter: false }).finally(cleanup);
  };

  if (doc.readyState === "complete") start();
  else iframe.onload = start;
}

export function printHtmlDocument(html) {
  if (typeof window === "undefined") return;

  const win = window.open("", "_blank", "width=520,height=400");
  if (!win) {
    printViaIframe(html);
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
    printViaIframe(html);
    return;
  }

  const start = () => {
    void settleAndPrint(win, win.document, { closeAfter: true });
  };

  if (win.document.readyState === "complete") start();
  else win.onload = start;
}

export function printHtml({ title = "Print", styles = "", bodyHtml }) {
  printHtmlDocument(
    `<!DOCTYPE html><html><head><meta charset="utf-8" /><title>${title}</title><style>${styles}</style></head><body>${bodyHtml}</body></html>`
  );
}
