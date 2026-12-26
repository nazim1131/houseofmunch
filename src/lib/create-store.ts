import { useSyncExternalStore } from "react";

export interface Store<T> {
  get: () => T;
  set: (next: T | ((prev: T) => T)) => void;
  subscribe: (listener: () => void) => () => void;
  /** React hook: re-renders when the selected slice changes. */
  use: <S>(selector: (state: T) => S) => S;
}

/**
 * Tiny external store. `persistKey` mirrors the state to localStorage; the saved
 * value is only loaded after hydration so server and first client render match.
 */
export function createStore<T>(initial: T, persistKey?: string): Store<T> {
  let state = initial;
  let hydrated = false;
  const listeners = new Set<() => void>();

  const emit = () => listeners.forEach((l) => l());

  const hydrate = () => {
    if (hydrated || !persistKey || typeof window === "undefined") return;
    hydrated = true;
    try {
      const raw = window.localStorage.getItem(persistKey);
      if (raw) {
        state = JSON.parse(raw) as T;
        emit();
      }
    } catch {
      // Ignore unreadable storage and keep the initial state.
    }
  };

  const store: Store<T> = {
    get: () => state,
    set: (next) => {
      state = typeof next === "function" ? (next as (prev: T) => T)(state) : next;
      if (persistKey && typeof window !== "undefined") {
        try {
          window.localStorage.setItem(persistKey, JSON.stringify(state));
        } catch {
          // Storage may be unavailable (private mode); state still updates in memory.
        }
      }
      emit();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      // Load persisted state once the first component has mounted (after hydration).
      queueMicrotask(hydrate);
      return () => listeners.delete(listener);
    },
    use: (selector) =>
      useSyncExternalStore(
        store.subscribe,
        () => selector(state),
        () => selector(initial),
      ),
  };

  return store;
}
