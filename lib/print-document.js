export function printHtmlDocument(html) {
  if (typeof window === "undefined") return;

  const win = window.open("", "_blank", "noopener,noreferrer,width=520,height=400");
  if (!win) {
    // Popup blocked — fall back to hidden iframe.
    printViaIframe(html);
    return;
  }

  win.document.open();
  win.document.write(html);
  win.document.close();

  const run = () => {
    const images = [...win.document.images];
    Promise.all(
      images.map((img) =>
        img.complete
          ? Promise.resolve()
          : new Promise((resolve) => {
              img.onload = resolve;
              img.onerror = resolve;
            })
      )
    ).then(() => {
      win.focus();
      win.print();
      window.setTimeout(() => {
        try {
          win.close();
        } catch {
          /* ignore */
        }
      }, 400);
    });
  };

  if (win.document.readyState === "complete") run();
  else win.onload = run;
}

function printViaIframe(html) {
  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  Object.assign(iframe.style, {
    position: "fixed",
    right: "0",
    bottom: "0",
    width: "0",
    height: "0",
    border: "0",
    visibility: "hidden",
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
  const cleanup = () => window.setTimeout(() => iframe.remove(), 800);
  const run = async () => {
    const images = [...doc.images];
    await Promise.all(
      images.map((img) =>
        img.complete
          ? Promise.resolve()
          : new Promise((resolve) => {
              img.onload = resolve;
              img.onerror = resolve;
            })
      )
    );
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    cleanup();
  };
  void run();
}

export function printHtml({ title = "Print", styles = "", bodyHtml }) {
  printHtmlDocument(`<!DOCTYPE html><html><head><meta charset="utf-8" /><title>${title}</title><style>${styles}</style></head><body>${bodyHtml}</body></html>`);
}
