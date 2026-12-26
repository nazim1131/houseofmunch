/** Decorative SVG illustrations matching the House Of Munch My Orders reference design. */

export function OrdersHeaderWave() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1440 28"
      preserveAspectRatio="none"
      className="pointer-events-none select-none block w-full h-4 sm:h-6 -mt-px"
      fill="none"
    >
      <path
        d="M0 10C260 28 540 2 840 12C1120 22 1290 22 1440 8V22C1290 28 1120 28 840 20C540 10 260 32 0 18V10Z"
        fill="#f5b900"
      />
      <path d="M0 0H1440V8C1290 22 1120 22 840 12C540 2 260 28 0 10V0Z" fill="#b9150e" />
      <path d="M0 18C260 32 540 10 840 20C1120 28 1290 28 1440 22V28H0V18Z" fill="#fff9ed" />
    </svg>
  );
}

export function OrdersSideDoodles() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-0 overflow-hidden z-0"
    >
      {/* Left-edge burger outline with yellow accent strokes */}
      <svg
        viewBox="0 0 116 96"
        className="hidden lg:block absolute top-72 -left-3 w-28 xl:w-32 h-24 text-[#e9beaa] opacity-90 -rotate-12"
        fill="none"
      >
        <path
          d="M16 42C16 24 33 14 52 14C71 14 88 24 88 42H16Z"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path
          d="M36 25H40M56 22H60M47 31H51M66 31H70"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <path
          d="M12 51C19 48 25 54 32 51C39 46 45 54 52 51C59 48 65 54 72 51C79 48 85 54 92 51"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <rect x="14" y="58" width="76" height="10" rx="5" stroke="currentColor" strokeWidth="2.5" />
        <path
          d="M18 69H86V71C86 77 81 81 75 81H29C23 81 18 77 18 71V69Z"
          stroke="currentColor"
          strokeWidth="2.5"
        />
        <path
          d="M89 14L95 5M96 19L107 13M98 27L108 25"
          stroke="#f5b900"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
      </svg>

      {/* Right-edge fries outline with yellow accent strokes */}
      <svg
        viewBox="0 0 96 104"
        className="hidden lg:block absolute top-48 -right-2 w-24 xl:w-28 h-28 text-[#f5b900]/75 rotate-12"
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
        <path
          d="M68 84L79 88M64 91L74 96"
          stroke="#f5b900"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}
