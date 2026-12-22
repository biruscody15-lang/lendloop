const encoder = new TextEncoder();

export const HMAC_TIMESTAMP_HEADER = "x-lendloop-timestamp";
export const HMAC_SIGNATURE_HEADER = "x-lendloop-signature";
export const HMAC_EVENT_ID_HEADER = "x-lendloop-event-id";
export const HMAC_MAX_SKEW_SECONDS = 300; // 5 minutes

function bytesToHex(bytes: ArrayBuffer): string {
  const view = new Uint8Array(bytes);
  let hex = "";
  for (let i = 0; i < view.length; i++) {
    hex += view[i].toString(16).padStart(2, "0");
  }
  return hex;
}

export async function signHmacSha256(
  secret: string,
  timestamp: string,
  rawBody: string,
): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const data = encoder.encode(`${timestamp}.${rawBody}`);
  const signature = await crypto.subtle.sign("HMAC", key, data);
  return bytesToHex(signature);
}

export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function verifyHmacRequest(params: {
  secret: string;
  timestampHeader: string | null;
  signatureHeader: string | null;
  rawBody: string;
  maxSkewSeconds?: number;
}): Promise<{ ok: true } | { ok: false; reason: string }> {
  const {
    secret,
    timestampHeader,
    signatureHeader,
    rawBody,
    maxSkewSeconds = HMAC_MAX_SKEW_SECONDS,
  } = params;

  if (!timestampHeader || !signatureHeader) {
    return { ok: false, reason: "Missing HMAC headers" };
  }

  const trimmedTimestamp = timestampHeader.trim();
  if (!/^\d+$/.test(trimmedTimestamp)) {
    return { ok: false, reason: "Invalid timestamp format" };
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  const requestSeconds = Number(trimmedTimestamp);
  if (!Number.isSafeInteger(requestSeconds)) {
    return { ok: false, reason: "Invalid timestamp value" };
  }

  if (Math.abs(nowSeconds - requestSeconds) > maxSkewSeconds) {
    return { ok: false, reason: "Timestamp outside allowed 5-minute window" };
  }

  const expectedHex = await signHmacSha256(secret, trimmedTimestamp, rawBody);
  const providedHex = signatureHeader.trim().toLowerCase();

  if (!/^[0-9a-f]{64}$/.test(providedHex)) {
    return { ok: false, reason: "Invalid signature format" };
  }

  if (!timingSafeEqual(expectedHex, providedHex)) {
    return { ok: false, reason: "Invalid signature" };
  }

  return { ok: true };
}
