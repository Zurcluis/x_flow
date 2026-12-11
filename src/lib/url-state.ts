"use client";

import { useCallback, useSyncExternalStore } from "react";

const URL_STATE_EVENT = "xflow-url-state";

function subscribe(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("popstate", callback);
  window.addEventListener(URL_STATE_EVENT, callback);
  return () => {
    window.removeEventListener("popstate", callback);
    window.removeEventListener(URL_STATE_EVENT, callback);
  };
}

/**
 * Atualiza parâmetros de query no URL sem recarregar a página,
 * preservando a vista/filtro/item selecionado ao fazer refresh (F5).
 */
export function replaceUrlParams(
  updates: Record<string, string | null | undefined>
): void {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  let changed = false;
  for (const [key, value] of Object.entries(updates)) {
    const current = url.searchParams.get(key);
    if (value === null || value === undefined || value === "") {
      if (current !== null) {
        url.searchParams.delete(key);
        changed = true;
      }
    } else if (current !== value) {
      url.searchParams.set(key, value);
      changed = true;
    }
  }
  if (!changed) return;
  const next = `${url.pathname}${url.search}${url.hash}`;
  window.history.replaceState(window.history.state, "", next);
  window.dispatchEvent(new Event(URL_STATE_EVENT));
}

/**
 * Estado sincronizado com `?key=...` no URL.
 * Usa `useSyncExternalStore` para evitar mismatches de hidratação e
 * manter o estado intacto após refresh (F5) ou navegação voltar/avançar.
 */
export function useUrlState<T extends string>(
  key: string,
  defaultValue: T,
  allowed?: readonly T[]
): [T, (next: T) => void] {
  const getSnapshot = useCallback((): T => {
    if (typeof window === "undefined") return defaultValue;
    const raw = new URLSearchParams(window.location.search).get(key);
    if (raw === null || raw === "") return defaultValue;
    if (allowed && !allowed.includes(raw as T)) return defaultValue;
    return raw as T;
  }, [key, defaultValue, allowed]);

  const getServerSnapshot = useCallback((): T => defaultValue, [defaultValue]);

  const value = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const setValue = useCallback(
    (next: T) => {
      replaceUrlParams({ [key]: next === defaultValue ? null : next });
    },
    [key, defaultValue]
  );

  return [value, setValue];
}
