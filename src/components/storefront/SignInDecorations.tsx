/** Decorative SVG waves and outline food accents matching the House Of Munch Sign In reference design. */

export function SignInPageCornerWaves() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none fixed inset-0 overflow-hidden z-0"
    >
      {/* Top-left golden yellow wave */}
      <svg
        viewBox="0 0 260 150"
        className="absolute -top-2 -left-2 w-40 sm:w-56 lg:w-64 h-auto text-primary-yellow"
        fill="none"
      >
        <path d="M0 0H240C205 26 168 18 135 50C102 82 65 82 0 132V0Z" fill="currentColor" />
        <path
          d="M0 0H208C178 22 146 16 116 44C86 72 52 74 0 112V0Z"
          fill="#ffcf33"
          opacity="0.35"
        />
      </svg>

      {/* Bottom-right golden yellow wave */}
      <svg
        viewBox="0 0 280 160"
        className="absolute -bottom-2 -right-2 w-44 sm:w-60 lg:w-72 h-auto text-primary-yellow"
        fill="none"
      >
        <path d="M280 160H20C62 128 108 132 146 96C184 60 222 58 280 18V160Z" fill="currentColor" />
        <path
          d="M280 160H60C96 134 134 136 168 104C202 72 232 70 280 38V160Z"
          fill="#ffcf33"
          opacity="0.35"
        />
      </svg>
    </div>
  );
}

export function SignInOuterFoodDoodles() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none fixed inset-0 overflow-hidden z-0 hidden xl:block"
    >
      {/* Left-edge burger outline */}
      <svg
        viewBox="0 0 110 92"
        className="absolute top-[40%] -left-1 w-24 h-20 text-[#f5b900]/45 -rotate-12"
        fill="none"
      >
        <path
          d="M16 40C16 22 33 12 52 12C71 12 88 22 88 40H16Z"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path
          d="M12 49C19 46 25 52 32 49C39 46 45 52 52 49C59 46 65 52 72 49C79 46 85 52 92 49"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <rect x="14" y="56" width="76" height="10" rx="5" stroke="currentColor" strokeWidth="2.5" />
        <path
          d="M18 67H86V69C86 75 81 79 75 79H29C23 79 18 75 18 69V67Z"
          stroke="currentColor"
          strokeWidth="2.5"
        />
        <path
          d="M84 10L90 3M91 16L100 12M92 23L101 22"
          stroke="#f5b900"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
      </svg>

      {/* Upper-right pizza slice outline */}
      <svg
        viewBox="0 0 88 92"
        className="absolute top-[24%] right-3 w-20 h-20 text-[#f5b900]/45 rotate-12"
        fill="none"
      >
        <path
          d="M18 78L44 12L74 70C56 80 34 82 18 78Z"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path d="M22 68C39 74 55 72 70 63" stroke="currentColor" strokeWidth="2.4" />
        <circle cx="44" cy="40" r="5" stroke="currentColor" strokeWidth="2.2" />
        <circle cx="36" cy="56" r="4.5" stroke="currentColor" strokeWidth="2.2" />
        <circle cx="54" cy="54" r="4" stroke="currentColor" strokeWidth="2.2" />
      </svg>

      {/* Lower-right fries outline */}
      <svg
        viewBox="0 0 88 96"
        className="absolute top-[52%] right-3 w-20 h-22 text-[#f5b900]/45 -rotate-12"
        fill="none"
      >
        <path
          d="M20 34L17 13H25L28 34M31 34L31 9H39L39 34M43 34L45 11H53L51 34M54 34L60 15H67L61 34"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <path
          d="M15 34H67L60 76C59.5 80 56.5 82 53 82H29C25.5 82 22.5 80 22 76L15 34Z"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

export function SignInLeftPanelWave() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 420 90"
      preserveAspectRatio="none"
      className="pointer-events-none select-none absolute inset-x-0 bottom-0 w-full h-14 sm:h-16 block z-0"
      fill="none"
    >
      <path d="M0 16C92 48 190 54 295 26C355 10 392 4 420 8V90H0V16Z" fill="#f5b900" />
      <path
        d="M0 32C110 62 215 62 325 32C368 20 398 18 420 22V90H0V32Z"
        fill="#ffcf33"
        opacity="0.35"
      />
    </svg>
  );
}

export function SignInYellowStrokes({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 28 24"
      className={`pointer-events-none select-none w-5 h-5 text-primary-yellow shrink-0 ${className}`}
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
