import type {
  Coordinates,
  ForwardGeocodingProvider,
  GeocodingSearchResult,
  MapProvidersConfig,
  ReverseGeocodeResult,
  ReverseGeocodingProvider,
  TileProviderConfig,
} from "./types";

const DEFAULT_OSM_TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const DEFAULT_OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors';
const DEFAULT_NOMINATIM_SEARCH_URL = "https://nominatim.openstreetmap.org/search";
const DEFAULT_NOMINATIM_REVERSE_URL = "https://nominatim.openstreetmap.org/reverse";
const PUBLIC_NOMINATIM_MIN_INTERVAL_MS = 1100;

export function isValidLatitude(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= -90 && value <= 90;
}

export function isValidLongitude(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= -180 && value <= 180;
}

export function areValidCoordinates(latitude: unknown, longitude: unknown): boolean {
  return isValidLatitude(latitude) && isValidLongitude(longitude);
}

export function roundCoordinate(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}

export function formatCoordinates(latitude: number, longitude: number): string {
  return `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`;
}

/**
 * Generates an OpenStreetMap web link centered on exact coordinates without any Google dependency.
 */
export function buildExternalMapUrl(latitude: number, longitude: number): string {
  const lat = encodeURIComponent(latitude.toFixed(6));
  const lng = encodeURIComponent(longitude.toFixed(6));
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`;
}

interface NominatimAddressParts {
  house_number?: string;
  road?: string;
  neighbourhood?: string;
  suburb?: string;
  city?: string;
  town?: string;
  village?: string;
  state?: string;
  postcode?: string;
  country?: string;
}

interface NominatimItem {
  place_id?: string | number;
  lat?: string | number;
  lon?: string | number;
  display_name?: string;
  name?: string;
  address?: NominatimAddressParts;
}

function readEnv(key: string): string {
  try {
    const env = import.meta.env as Record<string, string | undefined>;
    return (env?.[key] ?? "").trim();
  } catch {
    return "";
  }
}

export function getDefaultTileProvider(): TileProviderConfig {
  const urlTemplate = readEnv("VITE_MAP_TILE_URL") || DEFAULT_OSM_TILE_URL;
  const attribution = readEnv("VITE_MAP_TILE_ATTRIBUTION") || DEFAULT_OSM_ATTRIBUTION;
  const maxZoomRaw = Number(readEnv("VITE_MAP_TILE_MAX_ZOOM"));
  const maxZoom =
    Number.isFinite(maxZoomRaw) && maxZoomRaw >= 1 && maxZoomRaw <= 22 ? maxZoomRaw : 19;

  return {
    id: urlTemplate === DEFAULT_OSM_TILE_URL ? "osm-standard-dev" : "configured-tile-provider",
    name:
      urlTemplate === DEFAULT_OSM_TILE_URL
        ? "OpenStreetMap Standard (Development)"
        : "Configured Map Tile Provider",
    urlTemplate,
    attribution,
    maxZoom,
    usageNotes:
      "Public OSM tiles are intended for development testing. Configure VITE_MAP_TILE_URL for a hosted or self-hosted tile provider in production.",
  };
}

function formatResultLabel(item: NominatimItem, fallbackLat: number, fallbackLng: number): string {
  if (typeof item.display_name === "string" && item.display_name.trim()) {
    return item.display_name.trim();
  }
  const parts = item.address
    ? [
        item.name,
        item.address.house_number,
        item.address.road,
        item.address.suburb || item.address.neighbourhood,
        item.address.city || item.address.town || item.address.village,
        item.address.state,
        item.address.postcode,
      ]
        .filter((v): v is string => Boolean(v && v.trim()))
        .join(", ")
    : "";
  return parts || formatCoordinates(fallbackLat, fallbackLng);
}

/**
 * Creates replaceable HTTP forward + reverse geocoding providers with response caching,
 * request deduplication, and automatic throttling when targeting public Nominatim endpoints.
 *
 * Swap providers via VITE_GEOCODE_FORWARD_URL / VITE_GEOCODE_REVERSE_URL or `setMapProviders()`.
 */
export function createNominatimCompatibleProviders(options?: {
  forwardUrl?: string;
  reverseUrl?: string;
  providerId?: string;
  providerName?: string;
}): {
  forwardGeocoding: ForwardGeocodingProvider;
  reverseGeocoding: ReverseGeocodingProvider;
} {
  const forwardUrl =
    options?.forwardUrl ?? (readEnv("VITE_GEOCODE_FORWARD_URL") || DEFAULT_NOMINATIM_SEARCH_URL);
  const reverseUrl =
    options?.reverseUrl ?? (readEnv("VITE_GEOCODE_REVERSE_URL") || DEFAULT_NOMINATIM_REVERSE_URL);
  const providerId = options?.providerId ?? "osm-nominatim-compatible";
  const providerName =
    options?.providerName ??
    (readEnv("VITE_GEOCODE_PROVIDER_NAME") || "OpenStreetMap Nominatim (Explicit Search Only)");

  const searchCache = new Map<string, GeocodingSearchResult[]>();
  const reverseCache = new Map<string, ReverseGeocodeResult | null>();
  const inflightSearch = new Map<string, Promise<GeocodingSearchResult[]>>();
  const inflightReverse = new Map<string, Promise<ReverseGeocodeResult | null>>();
  let lastRequestAt = 0;

  const isPublicNominatim = (url: string) => url.includes("nominatim.openstreetmap.org");

  async function respectRateLimit(url: string, signal?: AbortSignal): Promise<void> {
    if (!isPublicNominatim(url)) return;
    const elapsed = Date.now() - lastRequestAt;
    const waitMs = PUBLIC_NOMINATIM_MIN_INTERVAL_MS - elapsed;
    if (waitMs > 0) {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => {
          signal?.removeEventListener("abort", onAbort);
          resolve();
        }, waitMs);
        const onAbort = () => {
          clearTimeout(timer);
          reject(new DOMException("Aborted", "AbortError"));
        };
        signal?.addEventListener("abort", onAbort, { once: true });
      });
    }
    lastRequestAt = Date.now();
  }

  const forwardGeocoding: ForwardGeocodingProvider = {
    id: providerId,
    name: providerName,
    async search(rawQuery: string, signal?: AbortSignal): Promise<GeocodingSearchResult[]> {
      const query = rawQuery.trim();
      if (query.length < 3) {
        throw new Error("Enter at least 3 characters to search for a location.");
      }

      const cacheKey = query.toLowerCase();
      const cached = searchCache.get(cacheKey);
      if (cached) return cached;

      const existing = inflightSearch.get(cacheKey);
      if (existing) return existing;

      const promise = (async () => {
        await respectRateLimit(forwardUrl, signal);
        const url = new URL(forwardUrl);
        url.searchParams.set("q", query);
        url.searchParams.set("format", "jsonv2");
        url.searchParams.set("addressdetails", "1");
        url.searchParams.set("limit", "5");

        const res = await fetch(url.toString(), {
          method: "GET",
          headers: { Accept: "application/json" },
          ...(signal ? { signal } : {}),
        });
        if (!res.ok) {
          throw new Error(
            `Location search failed (${res.status}). Enter the address manually below.`,
          );
        }
        const payload = (await res.json()) as unknown;
        if (!Array.isArray(payload)) return [];

        const results: GeocodingSearchResult[] = [];
        for (const entry of payload as NominatimItem[]) {
          const lat = Number(entry.lat);
          const lng = Number(entry.lon);
          if (!areValidCoordinates(lat, lng)) continue;
          const formattedAddress = formatResultLabel(entry, lat, lng);
          results.push({
            id: String(entry.place_id ?? `${lat},${lng}`),
            latitude: roundCoordinate(lat),
            longitude: roundCoordinate(lng),
            formattedAddress,
            displayLabel:
              entry.name?.trim() || formattedAddress.split(",")[0]?.trim() || formattedAddress,
            providerId,
          });
        }
        searchCache.set(cacheKey, results);
        return results;
      })();

      inflightSearch.set(cacheKey, promise);
      try {
        return await promise;
      } finally {
        inflightSearch.delete(cacheKey);
      }
    },
  };

  const reverseGeocoding: ReverseGeocodingProvider = {
    id: providerId,
    name: providerName,
    async reverse(coords: Coordinates, signal?: AbortSignal): Promise<ReverseGeocodeResult | null> {
      if (!areValidCoordinates(coords.latitude, coords.longitude)) {
        throw new Error("Invalid map coordinates selected.");
      }
      const cacheKey = `${coords.latitude.toFixed(5)},${coords.longitude.toFixed(5)}`;
      if (reverseCache.has(cacheKey)) {
        return reverseCache.get(cacheKey) ?? null;
      }

      const existing = inflightReverse.get(cacheKey);
      if (existing) return existing;

      const promise = (async () => {
        await respectRateLimit(reverseUrl, signal);
        const url = new URL(reverseUrl);
        url.searchParams.set("lat", coords.latitude.toFixed(6));
        url.searchParams.set("lon", coords.longitude.toFixed(6));
        url.searchParams.set("format", "jsonv2");
        url.searchParams.set("addressdetails", "1");

        const res = await fetch(url.toString(), {
          method: "GET",
          headers: { Accept: "application/json" },
          ...(signal ? { signal } : {}),
        });
        if (!res.ok) {
          throw new Error(
            `Reverse geocoding failed (${res.status}). Your pinned coordinates are preserved; please edit the address manually.`,
          );
        }
        const entry = (await res.json()) as NominatimItem & { error?: string };
        if (entry?.error || !entry) {
          reverseCache.set(cacheKey, null);
          return null;
        }
        const formattedAddress = formatResultLabel(entry, coords.latitude, coords.longitude);
        const result: ReverseGeocodeResult = {
          latitude: roundCoordinate(coords.latitude),
          longitude: roundCoordinate(coords.longitude),
          formattedAddress,
          displayLabel:
            entry.name?.trim() || formattedAddress.split(",")[0]?.trim() || formattedAddress,
          providerId,
        };
        reverseCache.set(cacheKey, result);
        return result;
      })();

      inflightReverse.set(cacheKey, promise);
      try {
        return await promise;
      } finally {
        inflightReverse.delete(cacheKey);
      }
    },
  };

  return { forwardGeocoding, reverseGeocoding };
}

function createDefaultProviders(): MapProvidersConfig {
  const { forwardGeocoding, reverseGeocoding } = createNominatimCompatibleProviders();
  return {
    tiles: getDefaultTileProvider(),
    forwardGeocoding,
    reverseGeocoding,
  };
}

let activeProviders: MapProvidersConfig = createDefaultProviders();

export function getMapProviders(): MapProvidersConfig {
  return activeProviders;
}

export function setMapProviders(next: Partial<MapProvidersConfig>): void {
  activeProviders = {
    tiles: next.tiles ?? activeProviders.tiles,
    forwardGeocoding: next.forwardGeocoding ?? activeProviders.forwardGeocoding,
    reverseGeocoding: next.reverseGeocoding ?? activeProviders.reverseGeocoding,
  };
}

export function resetMapProviders(): void {
  activeProviders = createDefaultProviders();
}
