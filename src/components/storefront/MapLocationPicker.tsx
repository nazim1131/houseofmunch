import { useCallback, useEffect, useId, useRef, useState } from "react";
import type * as LeafletNamespace from "leaflet";
import { Icon } from "@/components/common/Icon";
import {
  areValidCoordinates,
  formatCoordinates,
  getMapProviders,
  roundCoordinate,
} from "@/lib/maps/providers";
import type { Coordinates, GeocodingSearchResult } from "@/lib/maps/types";

const DEFAULT_CENTER_INDIA: [number, number] = [20.5937, 78.9629];
const DEFAULT_OVERVIEW_ZOOM = 5;
const PINNED_ZOOM = 16;

function createRedPinDivIcon(L: typeof LeafletNamespace): LeafletNamespace.DivIcon {
  return L.divIcon({
    className: "hom-leaflet-pin-icon",
    html: `<span style="display:flex;align-items:center;justify-content:center;width:32px;height:40px;transform:translate(-50%,-100%);">
      <svg viewBox="0 0 32 40" width="32" height="40" aria-hidden="true">
        <path d="M16 1C7.7 1 1 7.7 1 16c0 10.6 15 23 15 23s15-12.4 15-23C31 7.7 24.3 1 16 1z" fill="#c92e22" stroke="#ffffff" stroke-width="2"/>
        <circle cx="16" cy="15" r="5.5" fill="#ffffff"/>
      </svg>
    </span>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

export interface MapLocationPickerProps {
  latitude?: number | undefined;
  longitude?: number | undefined;
  formattedAddress?: string | undefined;
  onCoordinatesChange: (coords: Coordinates | null) => void;
  onConfirmReverseGeocode: (result: {
    latitude: number;
    longitude: number;
    formattedAddress?: string;
  }) => void;
}

/**
 * Interactive Leaflet + OpenStreetMap location picker for delivery addresses.
 * Uses replaceable tile and geocoding providers and avoids keystroke autocomplete.
 */
export function MapLocationPicker({
  latitude,
  longitude,
  formattedAddress,
  onCoordinatesChange,
  onConfirmReverseGeocode,
}: MapLocationPickerProps) {
  const searchInputId = useId();
  const providers = getMapProviders();

  const hasSavedPin = areValidCoordinates(latitude, longitude);
  const [selectedCoords, setSelectedCoords] = useState<Coordinates | null>(() =>
    hasSavedPin ? { latitude: latitude!, longitude: longitude! } : null,
  );
  const [pinConfirmed, setPinConfirmed] = useState<boolean>(() => hasSavedPin);
  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<GeocodingSearchResult[]>([]);
  const [locating, setLocating] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [statusNote, setStatusNote] = useState<string>("");
  const [mapError, setMapError] = useState<string>("");

  const containerRef = useRef<HTMLDivElement>(null);
  const leafletRef = useRef<typeof LeafletNamespace | null>(null);
  const mapRef = useRef<LeafletNamespace.Map | null>(null);
  const markerRef = useRef<LeafletNamespace.Marker | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const reverseAbortRef = useRef<AbortController | null>(null);
  const onCoordsChangeRef = useRef(onCoordinatesChange);
  onCoordsChangeRef.current = onCoordinatesChange;

  useEffect(() => {
    if (areValidCoordinates(latitude, longitude)) {
      setSelectedCoords({ latitude: latitude!, longitude: longitude! });
    } else if (latitude === undefined && longitude === undefined) {
      setSelectedCoords(null);
    }
  }, [latitude, longitude]);

  const placeOrMoveMarker = useCallback((coords: Coordinates, zoom?: number) => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!L || !map) return;

    const latLng: [number, number] = [coords.latitude, coords.longitude];
    if (!markerRef.current) {
      const marker = L.marker(latLng, {
        draggable: true,
        icon: createRedPinDivIcon(L),
        title: "Delivery location pin",
      }).addTo(map);
      marker.on("dragend", () => {
        const pos = marker.getLatLng();
        const next: Coordinates = {
          latitude: roundCoordinate(pos.lat),
          longitude: roundCoordinate(pos.lng),
        };
        setSelectedCoords(next);
        setPinConfirmed(false);
        setStatusNote("Marker adjusted. Click Confirm Location to fetch the street address.");
        setMapError("");
        onCoordsChangeRef.current(next);
      });
      markerRef.current = marker;
    } else {
      markerRef.current.setLatLng(latLng);
    }
    if (zoom !== undefined) {
      map.setView(latLng, zoom);
    } else {
      map.panTo(latLng);
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || !containerRef.current) return;
    let active = true;

    void import("leaflet")
      .then((mod) => {
        if (!active || !containerRef.current) return;
        const L = ("default" in mod && mod.default ? mod.default : mod) as typeof LeafletNamespace;
        leafletRef.current = L;

        const initialCoords = areValidCoordinates(latitude, longitude)
          ? { latitude: latitude!, longitude: longitude! }
          : null;

        const map = L.map(containerRef.current, {
          center: initialCoords
            ? [initialCoords.latitude, initialCoords.longitude]
            : DEFAULT_CENTER_INDIA,
          zoom: initialCoords ? PINNED_ZOOM : DEFAULT_OVERVIEW_ZOOM,
          zoomControl: true,
          attributionControl: true,
        });

        L.tileLayer(providers.tiles.urlTemplate, {
          attribution: providers.tiles.attribution,
          maxZoom: providers.tiles.maxZoom,
          ...(providers.tiles.subdomains ? { subdomains: providers.tiles.subdomains } : {}),
        }).addTo(map);

        map.on("click", (event: LeafletNamespace.LeafletMouseEvent) => {
          const next: Coordinates = {
            latitude: roundCoordinate(event.latlng.lat),
            longitude: roundCoordinate(event.latlng.lng),
          };
          setSelectedCoords(next);
          setPinConfirmed(false);
          setStatusNote("Pin placed. Click Confirm Location to look up the address.");
          setMapError("");
          placeOrMoveMarker(next);
          onCoordsChangeRef.current(next);
        });

        mapRef.current = map;
        setMapReady(true);

        if (initialCoords) {
          placeOrMoveMarker(initialCoords, PINNED_ZOOM);
        }
      })
      .catch(() => {
        if (active) {
          setMapError("Interactive map preview unavailable. You can still enter your address.");
        }
      });

    return () => {
      active = false;
      searchAbortRef.current?.abort();
      reverseAbortRef.current?.abort();
      markerRef.current = null;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
    // Intentionally initialize Leaflet map once on mount with current provider config.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!mapReady) return;
    if (selectedCoords) {
      placeOrMoveMarker(selectedCoords);
    } else if (markerRef.current && mapRef.current) {
      mapRef.current.removeLayer(markerRef.current);
      markerRef.current = null;
    }
  }, [mapReady, placeOrMoveMarker, selectedCoords]);

  async function handleSearch() {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 3) {
      setMapError("Enter at least 3 characters before clicking Search.");
      return;
    }
    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;

    setSearching(true);
    setMapError("");
    setStatusNote("");
    try {
      const results = await providers.forwardGeocoding.search(trimmed, controller.signal);
      setSearchResults(results);
      if (results.length === 0) {
        setStatusNote(
          "No matching locations found. Try a nearby landmark or click directly on the map.",
        );
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setMapError(err instanceof Error ? err.message : "Unable to search locations right now.");
    } finally {
      setSearching(false);
    }
  }

  function handleSelectSearchResult(result: GeocodingSearchResult) {
    const next: Coordinates = {
      latitude: result.latitude,
      longitude: result.longitude,
    };
    setSelectedCoords(next);
    setPinConfirmed(false);
    setSearchResults([]);
    setStatusNote(`Moved pin to ${result.displayLabel}. Click Confirm Location to apply.`);
    setMapError("");
    placeOrMoveMarker(next, PINNED_ZOOM);
    onCoordinatesChange(next);
  }

  function handleUseCurrentLocation() {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setMapError("Geolocation is not supported in this browser.");
      return;
    }
    setLocating(true);
    setMapError("");
    setStatusNote("");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const next: Coordinates = {
          latitude: roundCoordinate(position.coords.latitude),
          longitude: roundCoordinate(position.coords.longitude),
        };
        setLocating(false);
        setSelectedCoords(next);
        setPinConfirmed(false);
        setSearchResults([]);
        setStatusNote(
          "Current GPS location pinned. Click Confirm Location to look up the address.",
        );
        placeOrMoveMarker(next, PINNED_ZOOM);
        onCoordinatesChange(next);
      },
      (geoError) => {
        setLocating(false);
        const message =
          geoError.code === 1
            ? "Location permission was denied. Allow browser location access or click the map manually."
            : "Could not detect your current location. Please search or click directly on the map.";
        setMapError(message);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
    );
  }

  async function handleConfirmLocation() {
    if (!selectedCoords) {
      setMapError("Click on the map, search, or use your current location first.");
      return;
    }
    reverseAbortRef.current?.abort();
    const controller = new AbortController();
    reverseAbortRef.current = controller;

    setConfirming(true);
    setMapError("");
    try {
      const result = await providers.reverseGeocoding.reverse(selectedCoords, controller.signal);
      setPinConfirmed(true);
      if (result?.formattedAddress) {
        setStatusNote("Location confirmed and reverse-geocoded.");
        onConfirmReverseGeocode({
          latitude: selectedCoords.latitude,
          longitude: selectedCoords.longitude,
          formattedAddress: result.formattedAddress,
        });
      } else {
        setStatusNote(
          "Coordinates confirmed. Please ensure your street address above is complete.",
        );
        onConfirmReverseGeocode({
          latitude: selectedCoords.latitude,
          longitude: selectedCoords.longitude,
        });
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setPinConfirmed(true);
      onConfirmReverseGeocode({
        latitude: selectedCoords.latitude,
        longitude: selectedCoords.longitude,
      });
      setMapError(
        err instanceof Error
          ? err.message
          : "Reverse geocoding failed, but your coordinates remain saved.",
      );
    } finally {
      setConfirming(false);
    }
  }

  function handleClearPin() {
    setSelectedCoords(null);
    setPinConfirmed(false);
    setSearchResults([]);
    setStatusNote("Map pin cleared.");
    setMapError("");
    onCoordinatesChange(null);
  }

  return (
    <div
      data-testid="map-location-picker"
      className="rounded-2xl bg-white border border-[#e6dcd0] p-4 flex flex-col gap-3 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Icon name="location_on" className="text-lg text-primary-red shrink-0" />
          <span className="font-display text-sm font-bold text-[#2b1810]">
            Pin Delivery Location (OpenStreetMap)
          </span>
        </div>
        <button
          type="button"
          onClick={handleUseCurrentLocation}
          disabled={locating}
          className="min-h-10 inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-primary-yellow text-[#23150e] font-label text-xs font-semibold hover:brightness-95 transition disabled:opacity-60"
        >
          <Icon name="location_on" className="text-sm text-primary-red" />
          <span>{locating ? "Detecting..." : "Use My Current Location"}</span>
        </button>
      </div>

      {/* Explicit Location Search (Submit-only, never keystroke autocomplete) */}
      <div className="flex flex-col sm:flex-row gap-2">
        <label htmlFor={searchInputId} className="sr-only">
          Search delivery location
        </label>
        <input
          id={searchInputId}
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void handleSearch();
            }
          }}
          placeholder="Search street, sector, or landmark (click Search)"
          className="flex-1 min-w-0 rounded-xl border border-[#e6dcd0] bg-warm-cream/40 px-3.5 py-2 font-body text-sm text-[#2b1810] focus:border-primary-red focus:ring-primary-red"
        />
        <button
          type="button"
          onClick={() => void handleSearch()}
          disabled={searching}
          className="min-h-10 px-4 py-2 rounded-xl border border-[#e6dcd0] bg-warm-cream hover:bg-[#ffefd4] text-[#2b1810] font-label text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-60"
        >
          <Icon name="search" className="text-sm" />
          <span>{searching ? "Searching..." : "Search"}</span>
        </button>
      </div>

      {searchResults.length > 0 ? (
        <ul
          aria-label="Location search results"
          className="rounded-xl border border-[#e6dcd0] bg-warm-cream/60 divide-y divide-[#ebdfd2] max-h-44 overflow-y-auto"
        >
          {searchResults.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => handleSelectSearchResult(item)}
                className="w-full text-left px-3 py-2 hover:bg-[#ffefd4] transition-colors flex items-start gap-2"
              >
                <Icon name="location_on" className="text-sm text-primary-red mt-0.5 shrink-0" />
                <span className="font-body text-xs text-[#2b1810] line-clamp-2">
                  {item.formattedAddress}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {/* Interactive Leaflet Map Viewport */}
      <div className="relative w-full h-60 sm:h-72 rounded-xl overflow-hidden border border-[#e6dcd0] bg-[#fdf5e9]">
        <div
          ref={containerRef}
          aria-label="Interactive OpenStreetMap delivery location map"
          className="w-full h-full z-0"
        />
        {!mapReady ? (
          <div className="absolute inset-0 flex items-center justify-center bg-[#fdf5e9]/90 pointer-events-none">
            <span className="font-body text-xs text-[#6b5a52]">Loading map viewport...</span>
          </div>
        ) : null}
      </div>

      {/* Selected Coordinates, Confirmation & Reverse Geocode Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 pt-1">
        <div className="min-w-0 flex flex-col gap-0.5">
          {selectedCoords ? (
            <p className="font-mono text-xs text-[#2b1810] tabular-nums">
              Selected Coordinates:{" "}
              <strong>
                {formatCoordinates(selectedCoords.latitude, selectedCoords.longitude)}
              </strong>
              {pinConfirmed ? (
                <span className="ml-2 inline-flex items-center gap-1 text-[#15803d] font-sans font-semibold">
                  <Icon name="check_circle" className="text-xs" />
                  Confirmed
                </span>
              ) : null}
            </p>
          ) : (
            <p className="font-body text-xs text-[#6b5a52]">
              Click the map, drag the red marker, search, or use your current location to pin this
              address.
            </p>
          )}
          {formattedAddress ? (
            <p className="font-body text-xs text-[#6b5a52] break-words">
              Map Address: <span className="text-[#2b1810]">{formattedAddress}</span>
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {selectedCoords ? (
            <button
              type="button"
              onClick={handleClearPin}
              className="min-h-9 px-3 py-1.5 rounded-full border border-[#e6dcd0] text-[#6b5a52] hover:text-[#2b1810] font-label text-xs font-medium"
            >
              Clear Pin
            </button>
          ) : null}
          <button
            type="button"
            disabled={!selectedCoords || confirming}
            onClick={() => void handleConfirmLocation()}
            className="min-h-9 px-4 py-1.5 rounded-full bg-primary-red hover:bg-[#b0251b] text-light-on-primary font-label text-xs font-semibold disabled:opacity-50 inline-flex items-center gap-1.5"
          >
            <Icon name="check" className="text-sm" />
            <span>{confirming ? "Looking up address..." : "Confirm Location"}</span>
          </button>
        </div>
      </div>

      {statusNote ? (
        <p role="status" className="font-body text-xs text-[#15803d]">
          {statusNote}
        </p>
      ) : null}

      {mapError ? (
        <p role="alert" className="font-body text-xs text-error">
          {mapError}
        </p>
      ) : null}

      <div className="text-[11px] text-[#6b5a52] flex flex-wrap items-center justify-between gap-2 border-t border-[#f2e8dc] pt-2">
        <span>
          Map tiles &amp; data &copy;{" "}
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noopener noreferrer"
            className="underline hover:text-[#2b1810]"
          >
            OpenStreetMap
          </a>{" "}
          contributors.
        </span>
        <span>Zoom with map controls (+/-) and drag marker to fine-tune.</span>
      </div>
    </div>
  );
}
