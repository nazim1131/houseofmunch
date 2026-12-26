/** Decorative inline SVG illustrations styled to match the House Of Munch My Account design. */

export function AccountHeadingAccent() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 28 24"
      className="inline-block w-6 h-5 -mt-4 ml-1 text-primary-yellow shrink-0 pointer-events-none select-none"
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

export function AccountHeaderChefHat() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 220 120"
      className="pointer-events-none select-none w-44 sm:w-52 h-auto text-[#f2dfc7] opacity-80"
      fill="none"
    >
      <path d="M52 96C88 84 142 78 205 90" stroke="#f7d694" strokeWidth="5" strokeLinecap="round" />
      <g transform="translate(88 10) rotate(12)">
        <path
          d="M22 44C12 44 5 36 5 26C5 17 12 10 21 10C25 4 33 1 42 1C52 1 60 6 63 13C72 13 79 20 79 29C79 38 71 45 62 45H22Z"
          fill="#fff5e6"
          stroke="currentColor"
          strokeWidth="2.5"
        />
        <rect
          x="20"
          y="45"
          width="43"
          height="22"
          rx="4"
          fill="#fff5e6"
          stroke="currentColor"
          strokeWidth="2.5"
        />
        <path
          d="M32 50V61M42 49V62M52 50V61"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}

export function ProfileSummaryWave() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 400 84"
      preserveAspectRatio="none"
      className="pointer-events-none select-none absolute inset-x-0 bottom-0 w-full h-14"
      fill="none"
    >
      <path d="M0 44C78 22 140 62 224 54C304 46 356 18 400 4V84H0V44Z" fill="#fff1d6" />
      <path
        d="M170 84C244 68 328 38 400 0V52C342 72 268 84 170 84Z"
        fill="#f5b900"
        fillOpacity="0.88"
      />
      <path
        d="M0 64C76 48 164 68 250 74C320 79 368 62 400 46V84H0V64Z"
        fill="#fff8ea"
        fillOpacity="0.92"
      />
    </svg>
  );
}

export function AccountSidebarBottomArt() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none relative mt-auto pt-8 overflow-hidden"
    >
      <div className="px-4 pb-6 flex items-end justify-between opacity-25 text-white">
        {/* Burger outline illustration */}
        <svg viewBox="0 0 96 76" className="w-20 h-16 -rotate-12" fill="none">
          <path
            d="M14 34C14 18 30 8 48 8C66 8 82 18 82 34H14Z"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path
            d="M36 18H40M52 16H56M44 24H48M62 24H66M28 24H32"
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
          <rect
            x="12"
            y="49"
            width="72"
            height="10"
            rx="5"
            stroke="currentColor"
            strokeWidth="2.4"
          />
          <path
            d="M16 60H80V62C80 67 75 71 69 71H27C21 71 16 67 16 62V60Z"
            stroke="currentColor"
            strokeWidth="2.4"
          />
        </svg>
        {/* Fries outline illustration */}
        <svg viewBox="0 0 64 78" className="w-12 h-14 -translate-y-4 rotate-6" fill="none">
          <path
            d="M14 28L12 10H19L21 28M23 28L23 6H30L30 28M33 28L35 8H42L40 28M42 28L47 12H53L48 28"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M10 28H54L48 68C47.5 71 45 73 42 73H22C19 73 16.5 71 16 68L10 28Z"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <circle cx="32" cy="49" r="7" stroke="currentColor" strokeWidth="2.2" />
        </svg>
      </div>
      {/* Organic yellow and cream wave footer matching reference */}
      <svg
        viewBox="0 0 280 54"
        preserveAspectRatio="none"
        className="block w-full h-11"
        fill="none"
      >
        <path d="M0 32C64 38 118 22 178 12C224 4 256 6 280 12V54H0V32Z" fill="#f5b900" />
        <path d="M0 44C70 46 130 16 204 12C240 10 264 18 280 24V54H0V44Z" fill="#fff9ed" />
      </svg>
    </div>
  );
}

export function EmptyAddressMapArt() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 140 88"
      className="w-32 h-20 mx-auto mb-3 pointer-events-none select-none"
      fill="none"
    >
      {/* Sparkles */}
      <path
        d="M24 22L28 28M16 32L23 34M114 20L109 27M122 30L114 32"
        stroke="#f5b900"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      {/* Folded Map */}
      <path
        d="M24 54L52 44L78 52L116 42L122 64L80 74L52 66L18 74L24 54Z"
        fill="#f7e7d0"
        stroke="#e8d2b4"
        strokeWidth="1.5"
      />
      <path d="M52 44L52 66M78 52L80 74" stroke="#e2c6a1" strokeWidth="1.5" />
      <path d="M32 64C48 56 66 64 108 54" stroke="#fff9ed" strokeWidth="3" strokeLinecap="round" />
      {/* Pin shadow */}
      <ellipse cx="70" cy="56" rx="10" ry="3.5" fill="#d9c1a3" fillOpacity="0.6" />
      {/* Red location pin */}
      <path
        d="M70 10C58.4 10 49 19.2 49 30.6C49 44.5 70 56 70 56C70 56 91 44.5 91 30.6C91 19.2 81.6 10 70 10Z"
        fill="#c92e22"
      />
      <circle cx="70" cy="30" r="7.5" fill="#ffffff" />
    </svg>
  );
}
