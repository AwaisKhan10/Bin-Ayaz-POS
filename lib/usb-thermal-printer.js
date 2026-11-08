const STORAGE_KEY = "bapos-usb-thermal-printer";

const DEVICE_FILTERS = [
  { classCode: 7 }, // USB printer class
  { vendorId: 0x04b8 }, // Epson
  { vendorId: 0x0519 }, // Star
  { vendorId: 0x0dd4 }, // Custom
  { vendorId: 0x154f }, // Fiducia / POS
  { vendorId: 0x0483 }, // ST
  { vendorId: 0x0416 },
  { vendorId: 0x0fe6 },
  { vendorId: 0x1155 },
  { vendorId: 0x1504 },
  { vendorId: 0x1fc9 },
  { vendorId: 0x28e9 },
  { vendorId: 0x1a86 }, // WCH serial bridge (many POS-80)
  { vendorId: 0x20d1 },
  { vendorId: 0x6868 },
  { vendorId: 0x0b1b },
  { vendorId: 0x0525 },
  { vendorId: 0x0493 },
  { vendorId: 0x1cb0 },
  { vendorId: 0x0471 },
];

function canUseUsb() {
  return typeof navigator !== "undefined" && Boolean(navigator.usb);
}

export function readSavedUsbPrinter() {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.vendorId || !parsed?.productId) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveUsbPrinter(device) {
  if (typeof window === "undefined" || !device) return;
  window.localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      vendorId: device.vendorId,
      productId: device.productId,
      productName: device.productName || "USB Thermal",
      manufacturerName: device.manufacturerName || "",
    })
  );
}

export function clearSavedUsbPrinter() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(STORAGE_KEY);
}

export async function getAuthorizedUsbPrinter() {
  if (!canUseUsb()) return null;
  const saved = readSavedUsbPrinter();
  const devices = await navigator.usb.getDevices();
  if (!devices.length) return null;
  if (!saved) return devices[0];
  return (
    devices.find((d) => d.vendorId === saved.vendorId && d.productId === saved.productId) ||
    devices[0]
  );
}

export async function isDirectUsbPrintReady() {
  try {
    return Boolean(await getAuthorizedUsbPrinter());
  } catch {
    return false;
  }
}

/** One-time browser permission — pick the POS-80 / thermal USB device. */
export async function connectUsbThermalPrinter() {
  if (!canUseUsb()) {
    throw new Error("usbUnsupported");
  }
  const device = await navigator.usb.requestDevice({ filters: DEVICE_FILTERS });
  saveUsbPrinter(device);
  return {
    vendorId: device.vendorId,
    productId: device.productId,
    productName: device.productName || "USB Thermal",
  };
}

async function findOutEndpoint(device) {
  if (!device.configuration) await device.selectConfiguration(1);
  for (const iface of device.configuration.interfaces) {
    for (const alt of iface.alternates) {
      const endpoint = alt.endpoints.find((item) => item.direction === "out");
      if (!endpoint) continue;
      return {
        interfaceNumber: iface.interfaceNumber,
        alternateSetting: alt.alternateSetting,
        endpointNumber: endpoint.endpointNumber,
        packetSize: endpoint.packetSize || 64,
      };
    }
  }
  return null;
}

async function transferInChunks(device, endpointNumber, data, packetSize) {
  const size = Math.max(8, packetSize || 64);
  for (let offset = 0; offset < data.length; offset += size) {
    const slice = data.subarray(offset, Math.min(data.length, offset + size));
    await device.transferOut(endpointNumber, slice);
  }
}

/** Send raw ESC/POS bytes — no Chrome print dialog. */
export async function printBytesToUsbPrinter(data) {
  if (!canUseUsb()) throw new Error("usbUnsupported");
  const device = await getAuthorizedUsbPrinter();
  if (!device) throw new Error("usbNotConnected");

  let opened = false;
  let claimed = null;
  try {
    await device.open();
    opened = true;
    if (device.configuration === null) await device.selectConfiguration(1);

    const target = await findOutEndpoint(device);
    if (!target) throw new Error("usbNoEndpoint");

    await device.claimInterface(target.interfaceNumber);
    claimed = target.interfaceNumber;
    if (target.alternateSetting) {
      await device.selectAlternateInterface(target.interfaceNumber, target.alternateSetting);
    }

    const payload = data instanceof Uint8Array ? data : new Uint8Array(data);
    await transferInChunks(device, target.endpointNumber, payload, target.packetSize);
    return true;
  } finally {
    try {
      if (claimed != null) await device.releaseInterface(claimed);
    } catch {
      /* ignore */
    }
    try {
      if (opened) await device.close();
    } catch {
      /* ignore */
    }
  }
}
