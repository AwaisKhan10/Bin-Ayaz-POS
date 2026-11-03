import { APP_CONFIG } from "@/config/app";

export const ADMIN_CREDENTIALS_KEY = `${APP_CONFIG.storagePrefix}-firebase-admin`;

export function readAdminCredentials() {
  if (typeof window === "undefined") return "";
  try {
    return String(window.localStorage.getItem(ADMIN_CREDENTIALS_KEY) || "");
  } catch {
    return "";
  }
}

export function writeAdminCredentials(raw) {
  if (typeof window === "undefined") return false;
  const value = String(raw || "").trim();
  try {
    if (!value) {
      window.localStorage.removeItem(ADMIN_CREDENTIALS_KEY);
      return true;
    }
    const parsed = JSON.parse(value);
    if (!parsed?.client_email || !parsed?.private_key) return false;
    window.localStorage.setItem(ADMIN_CREDENTIALS_KEY, JSON.stringify(parsed));
    return true;
  } catch {
    return false;
  }
}

export function parseAdminCredentials(raw) {
  const value = String(raw || "").trim();
  if (!value) return null;
  try {
    const parsed = JSON.parse(value);
    if (!parsed?.client_email || !parsed?.private_key) return null;
    return parsed;
  } catch {
    return null;
  }
}
