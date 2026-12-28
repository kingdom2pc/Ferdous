import QRCode from "qrcode";

/**
 * Generates an instant, offline base64 PNG Data URL for QR codes.
 * Runs completely locally with zero network requests or external latency.
 */
export async function generateQrDataUrl(
  data: string,
  options?: { size?: number; margin?: number }
): Promise<string> {
  const size = options?.size || 130;
  const margin = options?.margin ?? 1;

  try {
    const url = await QRCode.toDataURL(data, {
      width: size,
      margin,
      errorCorrectionLevel: "M",
      color: {
        dark: "#000000",
        light: "#ffffff",
      },
    });
    return url;
  } catch (error) {
    console.error("Local QR code generation error:", error);
    // Fallback simple 1x1 transparent or empty
    return "";
  }
}

/**
 * Synchronous cached/inline QR generator fallback if needed
 */
const qrCache = new Map<string, string>();

export async function getCachedOrGenerateQr(data: string, size = 130): Promise<string> {
  const key = `${data}_${size}`;
  if (qrCache.has(key)) {
    return qrCache.get(key)!;
  }
  const result = await generateQrDataUrl(data, { size });
  if (result) {
    qrCache.set(key, result);
  }
  return result;
}
