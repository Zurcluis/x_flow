"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useSyncExternalStore } from "react";
import {
  normalizeMetaPixelId,
  OPEN_COOKIE_PREFERENCES_EVENT,
  openCookiePreferences,
  readTrackingConsent,
  TRACKING_CONSENT_STORAGE_KEY,
  type TrackingConsent,
  writeTrackingConsent,
} from "@/lib/meta-pixel";

type MetaPixelProps = {
  pixelId?: string;
};

type ConsentSnapshot = {
  hydrated: boolean;
  consent: TrackingConsent | null;
  forceOpen: boolean;
};

const SERVER_SNAPSHOT: ConsentSnapshot = {
  hydrated: false,
  consent: null,
  forceOpen: false,
};

const listeners = new Set<() => void>();
let forceOpenPreferences = false;
let cachedKey = "";
let cachedSnapshot: ConsentSnapshot = SERVER_SNAPSHOT;

function emitStoreChange() {
  for (const listener of listeners) {
    listener();
  }
}

function getClientSnapshot(): ConsentSnapshot {
  const consent = readTrackingConsent();
  const nextKey = `1:${consent ?? "unset"}:${forceOpenPreferences ? "1" : "0"}`;
  if (nextKey !== cachedKey) {
    cachedKey = nextKey;
    cachedSnapshot = {
      hydrated: true,
      consent,
      forceOpen: forceOpenPreferences,
    };
  }
  return cachedSnapshot;
}

function getServerSnapshot(): ConsentSnapshot {
  return SERVER_SNAPSHOT;
}

function subscribeConsentStore(callback: () => void) {
  listeners.add(callback);

  function onStorage(event: StorageEvent) {
    if (event.key === null || event.key === TRACKING_CONSENT_STORAGE_KEY) {
      emitStoreChange();
    }
  }

  function onOpenPreferences() {
    forceOpenPreferences = true;
    emitStoreChange();
  }

  window.addEventListener("storage", onStorage);
  window.addEventListener(OPEN_COOKIE_PREFERENCES_EVENT, onOpenPreferences);

  return () => {
    listeners.delete(callback);
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(OPEN_COOKIE_PREFERENCES_EVENT, onOpenPreferences);
  };
}

function ensureFbqBootstrap(pixelId: string) {
  if (typeof window === "undefined") return;

  if (!window.fbq) {
    const fbq = function (...args: unknown[]) {
      if (fbq.callMethod) {
        fbq.callMethod(...args);
      } else {
        fbq.queue?.push(args);
      }
    } as NonNullable<Window["fbq"]>;

    fbq.push = (...args: unknown[]) => fbq.queue?.push(args);
    fbq.loaded = true;
    fbq.version = "2.0";
    fbq.queue = [];
    window.fbq = fbq;
    if (!window._fbq) {
      window._fbq = fbq;
    }
  }

  if (!document.querySelector('script[data-xmotion-meta-pixel="true"]')) {
    const script = document.createElement("script");
    script.async = true;
    script.src = "https://connect.facebook.net/en_US/fbevents.js";
    script.dataset.xmotionMetaPixel = "true";
    document.head.appendChild(script);
  }

  if (window.__xmotionMetaPixelId !== pixelId) {
    window.fbq("init", pixelId);
    window.__xmotionMetaPixelId = pixelId;
  }
}

/**
 * Loads the Meta Pixel and tracks PageView events strictly after explicit RGPD consent.
 */
export function MetaPixel({ pixelId: rawPixelId }: MetaPixelProps) {
  const pixelId = normalizeMetaPixelId(rawPixelId);
  const pathname = usePathname();
  const lastTrackedPathRef = useRef<string | null>(null);

  const { hydrated, consent, forceOpen } = useSyncExternalStore(
    subscribeConsentStore,
    getClientSnapshot,
    getServerSnapshot,
  );

  useEffect(() => {
    if (!pixelId || !hydrated) return;

    if (consent !== "granted") {
      if (window.fbq && window.__xmotionMetaPixelId) {
        window.fbq("consent", "revoke");
      }
      lastTrackedPathRef.current = null;
      return;
    }

    ensureFbqBootstrap(pixelId);
    window.fbq?.("consent", "grant");

    if (lastTrackedPathRef.current !== pathname) {
      window.fbq?.("track", "PageView");
      lastTrackedPathRef.current = pathname;
    }
  }, [consent, hydrated, pathname, pixelId]);

  if (!pixelId || !hydrated) {
    return null;
  }

  const showBanner = consent === null || forceOpen;
  if (!showBanner) {
    return null;
  }

  function handleDecision(choice: TrackingConsent) {
    writeTrackingConsent(choice);
    forceOpenPreferences = false;
    emitStoreChange();
  }

  return (
    <aside className="cookie-banner" role="dialog" aria-label="Preferências de cookies">
      <div className="cookie-banner-copy">
        <span className="eyebrow">COOKIES DE MEDIÇÃO</span>
        <p>
          Usamos o Pixel da Meta apenas com o seu consentimento para medir pedidos de orçamento e
          melhorar os nossos anúncios.{" "}
          <Link
            href="/privacidade"
            onClick={() => {
              forceOpenPreferences = false;
              emitStoreChange();
            }}
          >
            Saber mais
          </Link>
          .
        </p>
      </div>
      <div className="cookie-banner-actions">
        <button
          type="button"
          className="cookie-btn cookie-btn-ghost"
          onClick={() => handleDecision("denied")}
        >
          Recusar
        </button>
        <button
          type="button"
          className="cookie-btn cookie-btn-primary"
          onClick={() => handleDecision("granted")}
        >
          Aceitar
        </button>
      </div>
    </aside>
  );
}

/**
 * Footer button to reopen cookie preferences when Meta Pixel is configured.
 */
export function CookiePreferencesButton() {
  if (!normalizeMetaPixelId(process.env.NEXT_PUBLIC_META_PIXEL_ID)) {
    return null;
  }

  return (
    <button type="button" className="footer-cookie-btn" onClick={openCookiePreferences}>
      Cookies
    </button>
  );
}
