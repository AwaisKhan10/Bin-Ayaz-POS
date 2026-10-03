/**
 * Reliable print for thermal / label printers.
 * - Prefer a real popup (no "noopener" — that returns null and blanks the job)
 * - Never use opacity:0 / 0×0 iframes (many drivers print a white page)
 */
export function printHtmlDocument(html) {
  if (typeof window === "undefined") return;

  // Do NOT pass "noopener" — window.open then returns null in Chrome.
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
      waitForDocument(win.document).then(() => {
        try {
          win.focus();
          win.print();
        } catch {
          /* ignore */
        }
        window.setTimeout(() => {
          try {
            win.close();
          } catch {
            /* ignore */
          }
        }, 800);
      });
    };

    if (win.document.readyState === "complete") run();
    else win.onload = run;
    return;
  }

  printViaIframe(html);
}

function printViaIframe(html) {
  const iframe = document.createElement("iframe");
  iframe.setAttribute("title", "print");
  // Keep real size and fully opaque — park it off-screen.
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
    zIndex: "0",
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

  waitForDocument(doc).then(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      cleanup();
    }
  });
}

function waitForDocument(doc) {
  const images = [...(doc.images || [])];
  if (!images.length) {
    return new Promise((resolve) => {
      window.requestAnimationFrame(() => window.setTimeout(resolve, 120));
    });
  }
  return Promise.all(
    images.map(
      (img) =>
        new Promise((resolve) => {
          if (img.complete && img.naturalWidth > 0) {
            resolve();
            return;
          }
          const done = () => resolve();
          img.onload = done;
          img.onerror = done;
          window.setTimeout(done, 1500);
        })
    )
  ).then(
    () =>
      new Promise((resolve) => {
        window.requestAnimationFrame(() => window.setTimeout(resolve, 120));
      })
  );
}

export function printHtml({ title = "Print", styles = "", bodyHtml }) {
  const safeBody = bodyHtml && String(bodyHtml).trim() ? bodyHtml : "<p>Print failed: empty content</p>";
  printHtmlDocument(
    `<!DOCTYPE html><html><head><meta charset="utf-8" /><title>${title}</title><style>${styles}</style></head><body>${safeBody}</body></html>`
  );
}
