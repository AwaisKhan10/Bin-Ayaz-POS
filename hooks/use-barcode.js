"use client";

import { useEffect, useRef, useState } from "react";

/**
 * USB barcode scanners act like a keyboard: they type digits very fast, then often send Enter.
 * This hook catches that pattern even when a search input is focused (React state can lag).
 */
export function useBarcodeBuffer(onScan, enabled = true) {
  const buffer = useRef("");
  const last = useRef(0);
  const onScanRef = useRef(onScan);

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    if (!enabled) return undefined;

    const flush = (code, event) => {
      const value = String(code || "").trim();
      if (value.length < 3) return;
      onScanRef.current?.(value);
      buffer.current = "";
      event?.preventDefault?.();
      event?.stopPropagation?.();
    };

    const onKey = (event) => {
      const target = event.target;
      const isField =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        Boolean(target?.isContentEditable);

      // Never steal keys from password / non-scan fields.
      if (
        target instanceof HTMLInputElement &&
        (target.type === "password" || target.type === "number" || target.dataset.noScan === "true")
      ) {
        return;
      }

      const now = Date.now();
      const gap = now - last.current;
      // Human typing is slow; scanners fire keys in < ~45ms gaps.
      if (gap > 80) buffer.current = "";
      last.current = now;

      if (event.key === "Enter") {
        // Prefer live DOM value when focus is in an input (scanner just filled it).
        if (isField && target instanceof HTMLInputElement) {
          const live = String(target.value || "").trim();
          if (live.length >= 3) {
            flush(live, event);
            return;
          }
        }
        if (buffer.current.length >= 3) {
          flush(buffer.current, event);
        }
        return;
      }

      if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        buffer.current += event.key;
      }
    };

    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [enabled]);
}

/**
 * After a USB scan that does NOT send Enter, auto-submit when typing pauses.
 * Works on the controlled query string while the POS search box is focused.
 */
export function useScanAutoSubmit(value, onScan, { minLength = 4, idleMs = 140 } = {}) {
  const lastChange = useRef(0);
  const lastValue = useRef("");
  const onScanRef = useRef(onScan);

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    const next = String(value || "").trim();
    const compact = next.replace(/[\s\-_/.\\|,]+/g, "");
    if (!next || compact.length < minLength) return undefined;
    // Numeric product barcodes, or invoice scans like BA-00110 / BA/00110 (no Enter).
    const productLike = /^\d{6,32}$/.test(compact);
    const invoiceLike = /^[a-z]{1,8}\d{3,12}$/i.test(compact) || /^[a-z]+[\-/.]\d+$/i.test(next);
    if (!productLike && !invoiceLike) return undefined;

    lastChange.current = Date.now();
    lastValue.current = next;
    const id = setTimeout(() => {
      if (lastValue.current !== next) return;
      onScanRef.current?.(next);
    }, idleMs);
    return () => clearTimeout(id);
  }, [value, minLength, idleMs]);
}

export function useDebouncedValue(value, delay = 160) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return v;
}
