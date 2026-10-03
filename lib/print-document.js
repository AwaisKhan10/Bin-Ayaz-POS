/**
 * Thermal / Seagull label print.
 * Critical: do NOT close the print window before the dialog finishes
 * (early close = blank white stickers on 4BARCODE).
 */
export function printHtmlDocument(html) {
  if (typeof window === "undefined") return;

  // Never use "noopener" — Chrome returns null and the job becomes blank.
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

  const run = () => {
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
        // Safety net — keep open while user is in the print dialog.
        window.setTimeout(close, 180_000);
      }
    }, 400);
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
    width: "520px",
    height: "400px",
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

  const cleanup = () => window.setTimeout(() => iframe.remove(), 60_000);
  const run = () => {
    window.setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        const done = () => cleanup();
        iframe.contentWindow?.addEventListener("afterprint", done, { once: true });
        window.setTimeout(done, 180_000);
      }
    }, 400);
  };

  if (doc.readyState === "complete") run();
  else iframe.onload = run;
}

export function printHtml({ title = "Print", styles = "", bodyHtml }) {
  const body = bodyHtml && String(bodyHtml).trim() ? bodyHtml : "<p style='color:#000;font-size:14px'>Empty print</p>";
  printHtmlDocument(
    `<!DOCTYPE html><html><head><meta charset="utf-8" /><title>${title}</title><style>${styles}</style></head><body>${body}</body></html>`
  );
}
