/**
 * House Of Munch brand & UI color tokens for the Owner Android App.
 * Aligned with the web platform palette (deep crimson, warm cream, golden yellow).
 */
export const colors = {
  // Brand
  brandRed: "#BE1512",
  brandRedDark: "#9B120D",
  brandRedSoft: "#FDECEB",
  brandYellow: "#F5B900",
  brandYellowSoft: "#FFF7DB",

  // Surfaces
  background: "#FDF8F1",
  surface: "#FFFFFF",
  surfaceMuted: "#F6EFE5",
  border: "#E8DDD0",
  borderStrong: "#D6C6B4",

  // Typography
  textPrimary: "#1F120C",
  textSecondary: "#614F46",
  textMuted: "#8C7B72",
  textOnBrand: "#FFFFFF",
  textOnYellow: "#2C1C00",

  // Semantic states
  success: "#15803D",
  successSoft: "#DCFCE7",
  warning: "#B45309",
  warningSoft: "#FEF3C7",
  error: "#B91C1C",
  errorSoft: "#FEE2E2",
  info: "#1D4ED8",
  infoSoft: "#DBEAFE",
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
} as const;

export const typography = {
  display: { fontSize: 28, fontWeight: "800" as const, lineHeight: 34 },
  titleLg: { fontSize: 22, fontWeight: "700" as const, lineHeight: 28 },
  titleMd: { fontSize: 18, fontWeight: "700" as const, lineHeight: 24 },
  titleSm: { fontSize: 16, fontWeight: "600" as const, lineHeight: 22 },
  body: { fontSize: 14, fontWeight: "400" as const, lineHeight: 20 },
  bodySm: { fontSize: 13, fontWeight: "400" as const, lineHeight: 18 },
  label: { fontSize: 12, fontWeight: "700" as const, lineHeight: 16 },
  caption: { fontSize: 11, fontWeight: "500" as const, lineHeight: 14 },
} as const;
