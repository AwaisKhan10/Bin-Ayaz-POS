export function printHtmlDocument(html) {
  if (typeof window === "undefined") return;

  const win = window.open("", "_blank", "noopener,noreferrer,width=420,height=720");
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

export const BARCODE_LABEL_STYLES = `
  @page { size: 50mm 30mm; margin: 1.5mm; }
  html, body {
    margin: 0; padding: 0; width: 50mm; height: 30mm;
    background: #fff; color: #000; font-family: Helvetica, Arial, sans-serif;
  }
  .label {
    width: 100%; height: 100%; display: flex; flex-direction: column;
    align-items: center; justify-content: center; text-align: center;
    page-break-after: always;
  }
  .label:last-child { page-break-after: auto; }
  .name { font-size: 9px; font-weight: 700; max-width: 46mm; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  .meta { font-size: 8px; margin-top: 1px; }
  .price { font-size: 10px; font-weight: 700; margin-top: 1px; }
  svg { display: block; margin: 2px auto 0; max-width: 46mm; height: 14mm; }
  .code { font-size: 9px; font-family: ui-monospace, Menlo, monospace; margin-top: 1px; }
`;

export function printHtml({ title = "Print", styles = "", bodyHtml }) {
  printHtmlDocument(`<!DOCTYPE html><html><head><meta charset="utf-8" /><title>${title}</title><style>${styles}</style></head><body>${bodyHtml}</body></html>`);
}
