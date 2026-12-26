/** Decorative SVG artwork matching the House Of Munch Cart page reference design. */

export function CartTopFoodDoodles() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-x-0 top-0 overflow-hidden h-44 z-0"
    >
      {/* Subtle burger outline upper-right */}
      <svg
        viewBox="0 0 96 76"
        className="hidden md:block absolute top-4 right-40 w-24 h-20 text-[#f0dbc0] opacity-75 -rotate-12"
        fill="none"
      >
        <path
          d="M14 34C14 18 30 8 48 8C66 8 82 18 82 34H14Z"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <path
          d="M34 18H38M52 16H56M44 24H48M62 24H66"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path
          d="M10 42C16 39 22 45 28 42C34 39 40 45 46 42C52 39 58 45 64 42C70 39 76 45 84 42"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <rect x="12" y="49" width="72" height="10" rx="5" stroke="currentColor" strokeWidth="2.4" />
        <path
          d="M16 60H80V62C80 67 75 71 69 71H27C21 71 16 67 16 62V60Z"
          stroke="currentColor"
          strokeWidth="2.4"
        />
      </svg>

      {/* Subtle fries outline far top-right */}
      <svg
        viewBox="0 0 64 78"
        className="hidden sm:block absolute top-3 right-8 w-16 h-20 text-[#f0dbc0] opacity-75 rotate-12"
        fill="none"
      >
        <path
          d="M14 28L12 10H19L21 28M23 28L23 6H30L30 28M33 28L35 8H42L40 28M42 28L47 12H53L48 28"
          stroke="currentColor"
          strokeWidth="2.3"
          strokeLinejoin="round"
        />
        <path
          d="M10 28H54L48 68C47.5 71 45 73 42 73H22C19 73 16.5 71 16 68L10 28Z"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

export function CartHeadingAccent() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 28 24"
      className="inline-block w-6 h-5 -mt-5 ml-1.5 text-primary-yellow shrink-0 pointer-events-none select-none"
      fill="none"
    >
      <path
        d="M4 13L10 4M11 16L22 10M13 21L24 19"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function BagSummaryHeaderWave() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 400 44"
      preserveAspectRatio="none"
      className="pointer-events-none select-none absolute inset-x-0 bottom-0 w-full h-9 block"
      fill="none"
    >
      <path d="M0 32C86 12 162 24 238 18C302 12 356 2 400 0V44H0V32Z" fill="#f5b900" />
      <path d="M0 34C96 14 176 28 258 22C318 18 364 12 400 10V44H0V34Z" fill="#ffffff" />
    </svg>
  );
}

export function CartPageBottomWave() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1440 44"
      preserveAspectRatio="none"
      className="pointer-events-none select-none block w-full h-7 sm:h-9 -mb-px"
      fill="none"
    >
      <path d="M0 24C240 42 520 38 820 18C1080 2 1290 4 1440 16V44H0V24Z" fill="#f5b900" />
      <path d="M0 32C260 46 560 40 870 22C1120 8 1310 10 1440 20V44H0V32Z" fill="#c92e22" />
    </svg>
  );
}
