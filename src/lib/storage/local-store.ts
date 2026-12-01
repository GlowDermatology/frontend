import { useSyncExternalStore } from "react";

/** The slice of `Storage` the store needs (a test passes a plain object). */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface LocalStoreOptions<T> {
  /** Bump when the stored shape changes: an envelope of another version reads as the fallback. */
  version: number;
  /**
   * Accepts what was read from storage: a type guard (`(x): x is T`), or a parser returning the
   * cleaned value, or `undefined` / `null` to reject it.
   */
  validate: ((value: unknown) => value is T) | ((value: unknown) => T | null | undefined);
  /** The value when nothing (valid) is stored; also the server snapshot. */
  fallback: T;
  /** For an array value: keep only the newest `max` items on `set`. */
  max?: number;
  /** Defaults to `window.localStorage` (looked up lazily, so it may be unavailable). */
  storage?: StorageLike | null;
}

export interface LocalStore<T> {
  subscribe: (listener: () => void) => () => void;
  /** The current value; the same reference until it changes (safe for `useSyncExternalStore`). */
  get: () => T;
  set: (value: T | ((current: T) => T)) => void;
  clear: () => void;
  /** The server snapshot. */
  getServerSnapshot: () => T;
}

function browserStorage(): StorageLike | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

/**
 * A typed, versioned `localStorage` value with an in-memory fallback (private mode, quota, blocked
 * storage), cross-tab sync through the `storage` event, and a stable `get()` snapshot.
 * Never throws. Read it in components only through `useLocalStore` (the server renders `fallback`).
 */
export function createLocalStore<T>(key: string, options: LocalStoreOptions<T>): LocalStore<T> {
  const { version, fallback, max } = options;
  const listeners = new Set<() => void>();
  let memory: T = fallback;
  /** `false` once storage threw: from then on the value lives in memory only. */
  let usable = true;
  let cachedRaw: string | null | undefined;
  let cachedValue: T = fallback;

  const storage = (): StorageLike | null =>
    options.storage === undefined ? browserStorage() : options.storage;

  const accept = (value: unknown): T | undefined => {
    const result = (options.validate as (value: unknown) => unknown)(value);
    if (result === true) return value as T;
    if (result === false || result === null || result === undefined) return undefined;
    return result as T;
  };

  const parse = (raw: string): T | undefined => {
    try {
      const envelope: unknown = JSON.parse(raw);
      if (
        typeof envelope !== "object" ||
        envelope === null ||
        (envelope as { v?: unknown }).v !== version
      ) {
        return undefined;
      }
      return accept((envelope as { data?: unknown }).data);
    } catch {
      return undefined;
    }
  };

  const emit = () => listeners.forEach((listener) => listener());

  const get = (): T => {
    const target = usable ? storage() : null;
    if (!target) return memory;
    let raw: string | null;
    try {
      raw = target.getItem(key);
    } catch {
      usable = false;
      return memory;
    }
    if (raw === cachedRaw) return cachedValue;
    cachedRaw = raw;
    cachedValue = raw === null ? fallback : (parse(raw) ?? fallback);
    memory = cachedValue;
    return cachedValue;
  };

  const write = (next: T) => {
    memory = next;
    const target = usable ? storage() : null;
    if (target) {
      try {
        const raw = JSON.stringify({ v: version, data: next });
        target.setItem(key, raw);
        cachedRaw = raw;
        cachedValue = next;
      } catch {
        usable = false;
      }
    }
    emit();
  };

  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === key) emit();
  };

  return {
    subscribe(listener) {
      listeners.add(listener);
      if (listeners.size === 1 && typeof window !== "undefined") {
        window.addEventListener("storage", onStorage);
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && typeof window !== "undefined") {
          window.removeEventListener("storage", onStorage);
        }
      };
    },
    get,
    getServerSnapshot: () => fallback,
    set(value) {
      let next = typeof value === "function" ? (value as (current: T) => T)(get()) : value;
      if (max !== undefined && Array.isArray(next) && next.length > max) {
        next = next.slice(next.length - max) as T;
      }
      write(next);
    },
    clear() {
      memory = fallback;
      const target = usable ? storage() : null;
      if (target) {
        try {
          target.removeItem(key);
        } catch {
          usable = false;
        }
      }
      cachedRaw = undefined;
      cachedValue = fallback;
      emit();
    },
  };
}

/** The store's value in a component: `fallback` on the server and during hydration. */
export function useLocalStore<T>(store: LocalStore<T>): T {
  return useSyncExternalStore(store.subscribe, store.get, store.getServerSnapshot);
}
