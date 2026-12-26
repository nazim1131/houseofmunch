/** Decorative SVG artwork matching the House Of Munch Contact page reference design. */

export function ContactTopFoodDoodles() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-x-0 top-0 overflow-hidden h-44 z-0"
    >
      {/* Subtle chef hat upper-center */}
      <svg
        viewBox="0 0 96 86"
        className="hidden sm:block absolute top-3 left-[40%] w-20 h-18 text-[#f0dbc0] opacity-75 -rotate-12"
        fill="none"
      >
        <path
          d="M24 44C14 44 7 36 7 27C7 18 14 11 23 11C27 5 35 2 44 2C54 2 62 7 65 14C74 14 81 21 81 30C81 39 73 45 64 45H24Z"
          stroke="currentColor"
          strokeWidth="2.6"
        />
        <rect x="22" y="45" width="44" height="22" rx="4" stroke="currentColor" strokeWidth="2.6" />
        <path
          d="M34 50V61M44 49V62M54 50V61"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>

      {/* Subtle burger outline top-right */}
      <svg
        viewBox="0 0 96 76"
        className="hidden md:block absolute top-4 right-28 w-20 h-16 text-[#f0dbc0] opacity-75 -rotate-12"
        fill="none"
      >
        <path
          d="M14 34C14 18 30 8 48 8C66 8 82 18 82 34H14Z"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path
          d="M34 18H38M52 16H56M44 24H48M62 24H66"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <path
          d="M10 42C16 39 22 45 28 42C34 39 40 45 46 42C52 39 58 45 64 42C70 39 76 45 84 42"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <rect x="12" y="49" width="72" height="10" rx="5" stroke="currentColor" strokeWidth="2.5" />
        <path
          d="M16 60H80V62C80 67 75 71 69 71H27C21 71 16 67 16 62V60Z"
          stroke="currentColor"
          strokeWidth="2.5"
        />
      </svg>

      {/* Subtle fries outline far top-right */}
      <svg
        viewBox="0 0 64 78"
        className="hidden sm:block absolute top-3 right-5 w-14 h-16 text-[#f0dbc0] opacity-75 rotate-12"
        fill="none"
      >
        <path
          d="M14 28L12 10H19L21 28M23 28L23 6H30L30 28M33 28L35 8H42L40 28M42 28L47 12H53L48 28"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <path
          d="M10 28H54L48 68C47.5 71 45 73 42 73H22C19 73 16.5 71 16 68L10 28Z"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

export function ContactHeadingAccent() {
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

export function ContactBrushUnderline() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 180 12"
      className="w-40 h-3 mt-1.5 text-primary-yellow pointer-events-none select-none"
      fill="none"
    >
      <path
        d="M3 8.5C52 3.5 112 2.5 177 5"
        stroke="currentColor"
        strokeWidth="4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function ContactBannerAccentWave() {
  return (
    <>
      <svg
        aria-hidden="true"
        viewBox="0 0 220 72"
        className="pointer-events-none select-none absolute bottom-0 left-0 w-44 h-16"
        fill="none"
      >
        <path d="M0 34C30 58 92 68 188 72H0V34Z" fill="#f5b900" />
      </svg>
      <svg
        aria-hidden="true"
        viewBox="0 0 28 24"
        className="pointer-events-none select-none w-6 h-5 text-primary-yellow -scale-x-100 mr-2 shrink-0"
        fill="none"
      >
        <path
          d="M4 13L10 4M11 16L22 10M13 21L24 19"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </svg>
    </>
  );
}

export function ContactBannerRightBurst() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 28 24"
      className="pointer-events-none select-none w-6 h-5 text-primary-yellow ml-2 shrink-0"
      fill="none"
    >
      <path
        d="M4 13L10 4M11 16L22 10M13 21L24 19"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function ContactFormCornerWave() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 260 96"
      className="pointer-events-none select-none absolute bottom-0 right-0 w-52 sm:w-64 h-20"
      fill="none"
    >
      <path d="M52 96C116 92 172 64 260 4V96H52Z" fill="#f5b900" />
      <path d="M96 96C152 88 206 58 260 22V96H96Z" fill="#c92e22" />
    </svg>
  );
}

export function ContactPageBottomWave() {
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
