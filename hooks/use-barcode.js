"use client";

import { useEffect, useRef, useState } from "react";

export function useBarcodeBuffer(onScan, enabled = true) {
  const buffer = useRef("");
  const last = useRef(0);

  useEffect(() => {
    if (!enabled) return undefined;
    const onKey = (event) => {
      const target = event.target;
      const typing =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target?.isContentEditable;
      const now = Date.now();
      if (now - last.current > 80) buffer.current = "";
      last.current = now;
      if (event.key === "Enter" && buffer.current.length >= 4 && !typing) {
        onScan(buffer.current);
        buffer.current = "";
        event.preventDefault();
        return;
      }
      if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !typing) {
        buffer.current += event.key;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enabled, onScan]);
}

export function useDebouncedValue(value, delay = 160) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return v;
}
