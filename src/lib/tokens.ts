import { randomBytes } from "node:crypto";

/**
 * Generates a high-entropy (192-bit CSPRNG) URL-safe public capability token.
 */
export function generatePublicToken(prefix: string): string {
  return `${prefix}_${randomBytes(24).toString("base64url")}`;
}

/**
 * Generates a high-entropy (128-bit CSPRNG) QC certificate identifier
 * without leaking internal workOrderId prefixes.
 */
export function generateQcCertificateNumber(year = new Date().getUTCFullYear()): string {
  return `QC-${year}-${randomBytes(16).toString("hex").toUpperCase()}`;
}
