export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface TileProviderConfig {
  id: string;
  name: string;
  urlTemplate: string;
  attribution: string;
  maxZoom: number;
  subdomains?: string[];
  usageNotes?: string;
}

export interface GeocodingSearchResult {
  id: string;
  latitude: number;
  longitude: number;
  formattedAddress: string;
  displayLabel: string;
  providerId: string;
}

export interface ReverseGeocodeResult {
  latitude: number;
  longitude: number;
  formattedAddress: string;
  displayLabel: string;
  providerId: string;
}

export interface ForwardGeocodingProvider {
  readonly id: string;
  readonly name: string;
  search(query: string, signal?: AbortSignal): Promise<GeocodingSearchResult[]>;
}

export interface ReverseGeocodingProvider {
  readonly id: string;
  readonly name: string;
  reverse(coords: Coordinates, signal?: AbortSignal): Promise<ReverseGeocodeResult | null>;
}

export interface MapProvidersConfig {
  tiles: TileProviderConfig;
  forwardGeocoding: ForwardGeocodingProvider;
  reverseGeocoding: ReverseGeocodingProvider;
}
