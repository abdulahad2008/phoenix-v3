import { createHmac, timingSafeEqual } from "node:crypto";

export function verifyWebhook(
  mode: string,
  token: string,
  challenge: string,
  verifyToken: string
): string | null {
  if (mode === "subscribe" && token === verifyToken) return challenge;
  return null;
}

export function verifySignature(
  payload: string,
  signature: string,
  appSecret: string
): boolean {
  const expected = `sha256=${createHmac("sha256", appSecret).update(payload).digest("hex")}`;
  // FIX(review): string === was vulnerable to timing attacks → use crypto.timingSafeEqual
  if (expected.length !== signature.length) return false;
  return timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
}
