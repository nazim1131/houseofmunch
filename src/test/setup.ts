import "@testing-library/jest-dom/vitest";

// Default Vitest unit tests to isolated non-API mode even when local `.env` sets VITE_API_BASE_URL.
// API integration tests opt in explicitly via `vi.stubEnv("VITE_API_BASE_URL", ...)`.
if (import.meta.env) {
  import.meta.env["VITE_API_BASE_URL"] = "";
}

Object.defineProperty(window, "scrollTo", {
  writable: true,
  value: () => {},
});

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {},
  }),
});
