import crypto from "crypto";

/**
 * Generates a cryptographically random QR token of 48 hex characters (>= 32 chars).
 */
export function generateQrToken(prefix = "tbl"): string {
  const cleanPrefix = prefix.replace(/[^a-z0-9]/gi, "").toLowerCase().slice(0, 8) || "tbl";
  const randomHex = crypto.randomBytes(20).toString("hex"); // 40 hex chars
  return `${cleanPrefix}_${randomHex}`;
}

