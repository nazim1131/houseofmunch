export const OFFICIAL_LOGO_PATH = "/images/HomLogo.png" as const;

export type BrandLogoVariant = "header" | "sidebar" | "sidebarCompact" | "auth" | "footer";
export type BrandLogoSurface = "light" | "dark" | "red" | "yellow";

export interface BrandLogoProps {
  variant?: BrandLogoVariant;
  surface?: BrandLogoSurface;
  compact?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<BrandLogoVariant, { regular: string; compact: string }> = {
  header: {
    regular: "w-12 h-12 sm:w-[60px] sm:h-[60px]",
    compact: "w-11 h-11 sm:w-[58px] sm:h-[58px]",
  },
  sidebar: {
    regular: "w-[148px] h-[148px]",
    compact: "w-32 h-32",
  },
  sidebarCompact: {
    regular: "w-10 h-10",
    compact: "w-9 h-9",
  },
  auth: {
    regular: "w-40 h-40 sm:w-48 sm:h-48",
    compact: "w-32 h-32 sm:w-40 sm:h-40",
  },
  footer: {
    regular: "w-36 h-36 sm:w-40 sm:h-40",
    compact: "w-28 h-28 sm:w-36 sm:h-36",
  },
};

function getContainerClasses(_variant: BrandLogoVariant, surface: BrandLogoSurface): string {
  if (surface === "red") {
    return "rounded-full bg-light-surface-lowest shadow-sm";
  }
  if (surface === "yellow") {
    return "rounded-full bg-light-surface-lowest shadow-md";
  }
  if (surface === "dark") {
    return "rounded-full bg-light-surface-lowest shadow-sm";
  }
  return "";
}

/**
 * Canonical House Of Munch brand mark component.
 * Uses the unmodified transparent `/images/HomLogo.png` asset with preserved 1:1 proportions.
 */
export function BrandLogo({
  variant = "header",
  surface = "light",
  compact = false,
  className = "",
}: BrandLogoProps) {
  const sizeClass = compact ? SIZE_CLASSES[variant].compact : SIZE_CLASSES[variant].regular;
  const containerClass = getContainerClasses(variant, surface);
  const isCircularBadge = surface !== "light";
  // HomLogo.png (1254x1254) has top-right flames that shift the circular ring slightly down/left;
  // compensate optically so the artwork sits centered with equal breathing room inside circular badges.
  const imgClass = isCircularBadge
    ? "w-[82%] h-[82%] object-contain select-none translate-x-[1%] -translate-y-[1.8%]"
    : "w-full h-full object-contain select-none";

  return (
    <span
      className={`flex items-center justify-center shrink-0 aspect-square ${sizeClass} ${containerClass} ${className}`.trim()}
    >
      <img
        src={OFFICIAL_LOGO_PATH}
        alt="House Of Munch"
        width={1254}
        height={1254}
        loading="eager"
        decoding="async"
        className={imgClass}
      />
    </span>
  );
}
