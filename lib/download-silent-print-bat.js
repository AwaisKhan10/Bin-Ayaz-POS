/** Windows helper: Chrome with --kiosk-printing (no system print dialog). */
export function downloadSilentPrintBat(posUrl) {
  if (typeof document === "undefined") return;
  const url = String(posUrl || (typeof window !== "undefined" ? window.location.origin : "")).replace(
    /"/g,
    ""
  );
  const content = `@echo off
title Bin Ayaz POS - Silent Print
echo.
echo  Bin Ayaz POS - Direct print (no Windows print dialog)
echo  ----------------------------------------------------
echo  1. Set your thermal printer as Windows DEFAULT printer.
echo  2. Close ALL Chrome windows first.
echo  3. This window will open Chrome in silent-print mode.
echo.
echo  Opening: ${url}
echo.

set "CHROME="
if exist "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" set "CHROME=%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe"
if exist "%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe" set "CHROME=%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe"
if exist "%LocalAppData%\\Google\\Chrome\\Application\\chrome.exe" set "CHROME=%LocalAppData%\\Google\\Chrome\\Application\\chrome.exe"

if "%CHROME%"=="" (
  echo Chrome not found. Install Google Chrome, then try again.
  pause
  exit /b 1
)

start "" "%CHROME%" --kiosk-printing --user-data-dir="%LOCALAPPDATA%\\BinAyazPosChrome" "${url}"
`;

  const blob = new Blob([content], { type: "application/octet-stream" });
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = "Bin-Ayaz-POS-Silent-Print.bat";
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(href), 2000);
}
