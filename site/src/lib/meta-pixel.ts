export type TrackingConsent = "granted" | "denied";

export const TRACKING_CONSENT_STORAGE_KEY = "xmotion_tracking_consent";
export const OPEN_COOKIE_PREFERENCES_EVENT = "xmotion:open-cookie-preferences";

type FbqCommand = {
  (action: "init", pixelId: string): void;
  (action: "consent", value: "grant" | "revoke"): void;
  (
    action: "track",
    eventName: "PageView" | "Lead",
    params?: Record<string, string>,
    options?: { eventID?: string },
  ): void;
  callMethod?: (...args: unknown[]) => void;
  queue?: unknown[][];
  push?: (...args: unknown[]) => void;
  loaded?: boolean;
  version?: string;
};

declare global {
  interface Window {
    fbq?: FbqCommand;
    _fbq?: FbqCommand;
    __xmotionMetaPixelId?: string;
  }
}

/**
 * Validates that a Meta Pixel / Dataset ID is a 10-20 digit numeric string.
 */
export function normalizeMetaPixelId(raw?: string | null): string | null {
  const trimmed = raw?.trim();
  if (!trimmed || !/^\d{10,20}$/.test(trimmed)) {
    return null;
  }
  return trimmed;
}

/**
 * Parses persisted consent values strictly to avoid stale or malformed state.
 */
export function parseTrackingConsent(raw?: string | null): TrackingConsent | null {
  if (raw === "granted" || raw === "denied") {
    return raw;
  }
  return null;
}

export function readTrackingConsent(): TrackingConsent | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    return parseTrackingConsent(window.localStorage.getItem(TRACKING_CONSENT_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function writeTrackingConsent(value: TrackingConsent): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(TRACKING_CONSENT_STORAGE_KEY, value);
  } catch {
    // Storage unavailable (private browsing / restricted storage); runtime state still applies.
  }
}

export function openCookiePreferences(): void {
  if (typeof window === "undefined") {
    return;
  }
  window.dispatchEvent(new CustomEvent(OPEN_COOKIE_PREFERENCES_EVENT));
}

export type MetaLeadPayload = {
  service: string;
  coverage?: string;
  reference?: string;
};

/**
 * Fires Meta Pixel Lead only when consent is granted and fbq has been initialized.
 */
export function trackMetaLead(
  { service, coverage, reference }: MetaLeadPayload,
  win: Pick<Window, "fbq" | "__xmotionMetaPixelId" | "localStorage"> | undefined = typeof window !==
  "undefined"
    ? window
    : undefined,
): boolean {
  if (!win?.fbq || !win.__xmotionMetaPixelId) {
    return false;
  }

  let consent: TrackingConsent | null = null;
  try {
    consent = parseTrackingConsent(win.localStorage.getItem(TRACKING_CONSENT_STORAGE_KEY));
  } catch {
    return false;
  }

  if (consent !== "granted") {
    return false;
  }

  const params: Record<string, string> = {
    content_name: service,
    content_category: coverage?.trim() || service,
  };
  const eventId = reference?.trim();

  if (eventId) {
    win.fbq("track", "Lead", params, { eventID: eventId });
  } else {
    win.fbq("track", "Lead", params);
  }

  return true;
}
