/**
 * Validates that an external URL uses http(s) and rejects javascript:/data:/etc.
 */
export function sanitizeHttpUrl(
  value: unknown,
  options?: { httpsOnly?: boolean }
): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const allowed = options?.httpsOnly
      ? parsed.protocol === "https:"
      : parsed.protocol === "https:" || parsed.protocol === "http:";
    if (!allowed) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}
