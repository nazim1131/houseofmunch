import type { OrderDeliveryView } from "@/types/api";

export interface ResolvedDeliveryDisplay {
  primaryAddress: string | null;
  mapAreaAddress: string | null;
  landmark: string | null;
  contact: string | null;
  mapPinLabel: string | null;
  deliveryInstructions: string | null;
  copyableAddressText: string | null;
  searchQuery: string | null;
}

export interface ValidCoordinates {
  latitude: number;
  longitude: number;
  latitudeText: string;
  longitudeText: string;
  pairText: string;
}

export interface GoogleMapsTarget {
  url: string;
  mode: "coordinates" | "address";
}

function cleanText(value: string | undefined | null): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeForCompare(value: string): string {
  return value.toLowerCase().replace(/\s+/g, " ").trim();
}

export function getValidCoordinates(
  delivery?: OrderDeliveryView | null,
): ValidCoordinates | null {
  if (!delivery) return null;
  const { latitude, longitude } = delivery;
  if (
    typeof latitude !== "number" ||
    typeof longitude !== "number" ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null;
  }

  const latitudeText = String(latitude);
  const longitudeText = String(longitude);
  return {
    latitude,
    longitude,
    latitudeText,
    longitudeText,
    pairText: `${latitudeText}, ${longitudeText}`,
  };
}

export function buildCompleteDeliveryAddress(
  delivery?: OrderDeliveryView | null,
): ResolvedDeliveryDisplay {
  const manualAddress = cleanText(delivery?.address);
  const formattedAddress = cleanText(delivery?.formattedAddress);
  const landmark = cleanText(delivery?.landmark);
  const contact = cleanText(delivery?.contact);
  const mapPinLabel = cleanText(delivery?.mapPinLabel);
  const deliveryInstructions = cleanText(delivery?.deliveryInstructions);

  // Always preserve customer's manually entered address (house/building/street) first.
  const primaryAddress = manualAddress ?? formattedAddress;

  // Show reverse-geocoded formattedAddress as supplementary map-area context only if it adds new detail.
  const mapAreaAddress =
    manualAddress &&
    formattedAddress &&
    normalizeForCompare(formattedAddress) !== normalizeForCompare(manualAddress) &&
    !normalizeForCompare(manualAddress).includes(normalizeForCompare(formattedAddress))
      ? formattedAddress
      : null;

  const copyParts: string[] = [];
  if (primaryAddress) copyParts.push(primaryAddress);
  if (mapAreaAddress) copyParts.push(`Map Area: ${mapAreaAddress}`);
  if (landmark) copyParts.push(`Landmark: ${landmark}`);
  if (mapPinLabel) copyParts.push(`Pin Label: ${mapPinLabel}`);
  if (contact) copyParts.push(`Handoff Contact: ${contact}`);
  if (deliveryInstructions) copyParts.push(`Instructions: ${deliveryInstructions}`);

  const searchParts: string[] = [];
  if (primaryAddress) searchParts.push(primaryAddress);
  if (mapAreaAddress && !primaryAddress?.toLowerCase().includes(mapAreaAddress.toLowerCase())) {
    searchParts.push(mapAreaAddress);
  } else if (!primaryAddress && landmark) {
    searchParts.push(landmark);
  }

  return {
    primaryAddress,
    mapAreaAddress,
    landmark,
    contact,
    mapPinLabel,
    deliveryInstructions,
    copyableAddressText: copyParts.length > 0 ? copyParts.join("\n") : null,
    searchQuery: searchParts.length > 0 ? searchParts.join(", ") : null,
  };
}

export function buildGoogleMapsUrl(
  delivery?: OrderDeliveryView | null,
): GoogleMapsTarget | null {
  const coords = getValidCoordinates(delivery);
  if (coords) {
    return {
      url: `https://www.google.com/maps/search/?api=1&query=${coords.latitudeText},${coords.longitudeText}`,
      mode: "coordinates",
    };
  }

  const resolved = buildCompleteDeliveryAddress(delivery);
  if (resolved.searchQuery) {
    return {
      url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(resolved.searchQuery)}`,
      mode: "address",
    };
  }

  return null;
}
