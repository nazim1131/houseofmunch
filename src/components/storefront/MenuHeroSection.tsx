import { Icon } from "@/components/common/Icon";
import { SafeImage } from "@/components/common/SafeImage";
import { images } from "@/lib/images";

function ClocheBadgeIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="w-4 h-4 shrink-0">
      <path
        d="M4 16H20M6 16C6 12.1 8.7 9 12 9C15.3 9 18 12.1 18 16M12 9V7M10.5 7H13.5M5 18.5H19"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function LeafBadgeIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="w-4 h-4 shrink-0">
      <path
        d="M19 5C11.5 5 6.5 9.2 6.5 15.5C6.5 16.8 6.8 18 7.3 19C13.5 18.8 19 14.2 19 5Z"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      <path
        d="M6.5 19.5C9.5 15.8 12.8 12.2 16.5 8.5"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
}

function DeliveryBadgeIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="w-4 h-4 shrink-0">
      <path
        d="M3 7H13V15H3V7ZM13 10H17.2L20 12.8V15H13V10Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <circle cx="7.5" cy="17" r="2" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="16.5" cy="17" r="2" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

const HERO_FEATURES = [
  { key: "fresh", line1: "Freshly", line2: "Prepared", IconComponent: ClocheBadgeIcon },
  { key: "quality", line1: "Quality", line2: "Ingredients", IconComponent: LeafBadgeIcon },
  { key: "delivery", line1: "Delivered", line2: "with Care", IconComponent: DeliveryBadgeIcon },
] as const;

/**
 * Menu page hero ("The Munch Collection") modeled after the brand reference composition:
 * crimson gradient backdrop, subtle food doodles, yellow badge, brush underline, three
 * trust callouts, right-side `/images/hero/display-menu.png` showcase, and layered cream/yellow waves.
 */
export function MenuHeroSection() {
  return (
    <section
      aria-label="The Munch Collection"
      className="relative overflow-hidden bg-gradient-to-br from-[#B51214] via-[#8F0A0D] to-[#630406] text-light-on-primary"
    >
      {/* Warm studio spotlight behind the right-side display */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_72%_46%,rgba(232,42,42,0.28),transparent_56%)]"
      />

      {/* Subtle Decorative Food Line Doodles */}
      <svg
        aria-hidden="true"
        viewBox="0 0 64 64"
        fill="none"
        className="hidden sm:block pointer-events-none absolute top-3 left-2 lg:top-4 lg:left-3 w-12 h-12 lg:w-16 lg:h-16 text-light-on-primary/15 -rotate-12"
      >
        <path
          d="M12 26C12 17 20 11 32 11C44 11 52 17 52 26H12ZM10 32H54M11 38C15 41 20 36 25 39C30 42 35 36 40 39C45 42 49 37 53 38M13 44H51V48C51 50 47 52 32 52C17 52 13 50 13 48V44Z"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      <svg
        aria-hidden="true"
        viewBox="0 0 56 64"
        fill="none"
        className="hidden md:block pointer-events-none absolute top-3 left-[43%] w-11 h-12 lg:w-14 lg:h-16 text-light-on-primary/15 rotate-12"
      >
        <path
          d="M14 28L18 54H38L42 28H14ZM18 28V14M23 28V9M29 28V11M35 28V10M40 28V16"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      <svg
        aria-hidden="true"
        viewBox="0 0 48 64"
        fill="none"
        className="hidden lg:block pointer-events-none absolute bottom-20 left-[50%] -translate-x-1/2 w-10 h-14 text-light-on-primary/15 -rotate-12"
      >
        <path
          d="M14 22H34L31 54H17L14 22ZM12 22H36M24 22V11L30 7"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="24" cy="38" r="4" stroke="currentColor" strokeWidth="1.8" />
      </svg>

      {/* Main Two-Column Hero Content */}
      <div className="relative z-10 max-w-7xl mx-auto px-gutter-lg pt-8 pb-16 sm:pt-10 sm:pb-20 lg:pt-10 lg:pb-24 grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg lg:gap-gutter-xl items-center">
        {/* Left Column (~50% on desktop) */}
        <div className="lg:col-span-6 flex flex-col items-start gap-gutter-md">
          <span className="inline-flex items-center gap-2 px-gutter-md py-1.5 rounded-full bg-primary-yellow text-light-on-secondary font-label text-label-sm shadow-sm">
            <Icon name="chef_hat" className="text-title-md" />
            <span>Featured Kitchen Drop</span>
          </span>

          <div className="relative max-w-full">
            <h1 className="font-display font-bold text-[34px] sm:text-[42px] lg:text-[46px] xl:text-[52px] leading-[1.14] tracking-tight text-light-on-primary">
              <span>The </span>
              <span className="relative inline-block text-primary-yellow">
                Munch
                <svg
                  aria-hidden="true"
                  viewBox="0 0 180 16"
                  fill="none"
                  preserveAspectRatio="none"
                  className="pointer-events-none absolute left-0 -bottom-2 w-full h-3 text-primary-yellow"
                >
                  <path
                    d="M3 11C48 3 128 2 177 8"
                    stroke="currentColor"
                    strokeWidth="4.5"
                    strokeLinecap="round"
                  />
                </svg>
              </span>{" "}
              <span className="relative inline-block">
                Collection
                <svg
                  aria-hidden="true"
                  viewBox="0 0 32 28"
                  fill="none"
                  className="pointer-events-none hidden sm:block absolute -top-3 -right-6 w-6 h-5 text-primary-yellow"
                >
                  <path
                    d="M5 18L10 5M14 20L24 10"
                    stroke="currentColor"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            </h1>
          </div>

          <p className="font-body font-semibold text-base sm:text-lg lg:text-[19px] text-light-on-primary/95 max-w-xl leading-relaxed text-pretty mt-1">
            Every Craving Deserves Something Delicious.
          </p>

          {/* Three Feature Callouts with Yellow Icon Badges & Thin Vertical Yellow Separators */}
          <ul
            aria-label="Kitchen highlights"
            className="flex flex-wrap sm:flex-nowrap items-center gap-x-4 gap-y-3 sm:gap-5 pt-gutter-xs"
          >
            {HERO_FEATURES.map((item, idx) => {
              const IconComponent = item.IconComponent;
              return (
                <li key={item.key} className="contents">
                  {idx > 0 ? (
                    <span
                      aria-hidden="true"
                      className="hidden sm:block w-px h-9 bg-primary-yellow/65 shrink-0"
                    />
                  ) : null}
                  <div className="inline-flex items-center gap-2.5 shrink-0">
                    <span className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-[#FFF3CC] border border-primary-yellow/80 flex items-center justify-center shrink-0 shadow-sm">
                      <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-full border border-primary-yellow/75 bg-primary-yellow/25 flex items-center justify-center text-light-on-secondary">
                        <IconComponent />
                      </span>
                    </span>
                    <span className="font-label text-xs sm:text-sm font-bold leading-tight text-light-on-primary">
                      {item.line1}
                      <br />
                      {item.line2}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Right Column (~50% on desktop) */}
        <div className="lg:col-span-6 flex items-center justify-center">
          <SafeImage
            src={images.menuHeroDisplay}
            alt="House of Munch Explore Our Menu chalkboard display with fresh herbs, chilli flakes, rolling pin, and chef hat"
            fallbackLabel="The Munch Collection menu display"
            width={1200}
            height={840}
            loading="eager"
            fetchPriority="high"
            className="w-full max-w-[420px] sm:max-w-[500px] lg:max-w-full max-h-[260px] sm:max-h-[330px] lg:max-h-[380px] xl:max-h-[420px] object-contain mx-auto drop-shadow-[0_18px_32px_rgba(0,0,0,0.45)]"
          />
        </div>
      </div>

      {/* Bottom Organic Curved Wave Transition (Yellow + Cream Layers) */}
      <div className="pointer-events-none absolute inset-x-0 -bottom-px w-full overflow-hidden leading-none">
        <svg
          aria-hidden="true"
          viewBox="0 0 1440 110"
          fill="none"
          preserveAspectRatio="none"
          className="w-full h-10 sm:h-14 lg:h-[74px] block"
        >
          <path
            d="M0 32C130 6 280 56 460 66C650 76 840 100 1060 72C1220 50 1345 14 1440 24V110H0V32Z"
            fill="#F5B900"
          />
          <path
            d="M0 54C165 24 350 40 520 74C740 106 1020 96 1240 58C1340 42 1400 38 1440 42V110H0V54Z"
            fill="#FFF9ED"
          />
        </svg>
      </div>
    </section>
  );
}
