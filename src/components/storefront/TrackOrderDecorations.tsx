/** Decorative SVG illustrations matching the House Of Munch Track Order reference design. */

export function TrackOrderSideDoodles() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-0 overflow-hidden z-0"
    >
      {/* Left-edge faint burger outline + yellow accents */}
      <svg
        viewBox="0 0 110 92"
        className="hidden lg:block absolute bottom-28 -left-2 w-28 h-24 text-[#eed5b6] opacity-85 -rotate-12"
        fill="none"
      >
        <path
          d="M16 40C16 22 33 12 52 12C71 12 88 22 88 40H16Z"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path
          d="M36 23H40M56 20H60M47 29H51M66 29H70"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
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
        {/* Small yellow dashes top-right of burger */}
        <path
          d="M90 12L97 5M95 20L104 16"
          stroke="#f5b900"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
      </svg>

      {/* Right-edge faint fries outline + yellow accents */}
      <svg
        viewBox="0 0 88 98"
        className="hidden lg:block absolute bottom-24 -right-1 w-24 h-26 text-[#eed5b6] opacity-85 rotate-12"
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
        <path
          d="M32 54C36 58 46 58 50 54"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        {/* Small yellow dashes bottom-right of fries */}
        <path
          d="M66 84L76 88M63 91L72 95"
          stroke="#f5b900"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}
