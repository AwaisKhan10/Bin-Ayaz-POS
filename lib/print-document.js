/**
 * Simple, reliable print for label/thermal printers.
 * Avoids blank pages from opacity:0, noopener null windows, and early close.
 */
export function printHtmlDocument(html) {
  if (typeof window === "undefined") return;

  const win = window.open("", "_blank", "width=480,height=360");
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

  const run = () => {
    window.setTimeout(() => {
      try {
        win.focus();
        win.print();
      } finally {
        // Keep window until user finishes the dialog — closing early = blank stickers.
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
  };

  if (win.document.readyState === "complete") run();
  else win.onload = run;
}

function printViaIframe(html) {
  const iframe = document.createElement("iframe");
  iframe.setAttribute("title", "print");
  Object.assign(iframe.style, {
    position: "fixed",
    left: "-10000px",
    top: "0",
    width: "480px",
    height: "360px",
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
  const run = () => {
    window.setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        cleanup();
      }
    }, 250);
  };

  if (doc.readyState === "complete") run();
  else iframe.onload = run;
}

export function printHtml({ title = "Print", styles = "", bodyHtml }) {
  printHtmlDocument(
    `<!DOCTYPE html><html><head><meta charset="utf-8" /><title>${title}</title><style>${styles}</style></head><body>${bodyHtml}</body></html>`
  );
}
