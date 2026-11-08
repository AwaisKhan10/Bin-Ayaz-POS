export const DEFAULT_SETTINGS = {
  companyName: "Bin Ayaz Fashion",
  currency: "PKR",
  timezone: "Asia/Karachi",
  taxPercent: 0,
  defaultDiscountPercent: 0,
  invoicePrefix: "BA",
  nextInvoiceNumber: 1,
  receiptFooter: "Thank you for shopping at Bin Ayaz Fashion.",
  receiptShowLogo: true,
  defaultReceiptStyle: "thermal",
  /** After Complete Sale, send receipt to printer immediately. */
  autoPrintOnComplete: true,
  /**
   * usb = try Direct USB first (no Chrome dialog when linked), else browser.
   * browser = always Chrome print screen.
   */
  printMethod: "usb",
  /** ESC/POS alignment — saved once, reused on every sale. */
  receiptCharsPerLine: 42,
  receiptLeftMargin: 0,
  receiptFeedLines: 3,
  lowStockThreshold: 5,
  allowNegativeStock: false,
  theme: "system",
  language: "en",
};
