import { useId } from "react";
import { Icon } from "@/components/common/Icon";
import { images } from "@/lib/images";

export interface InsideKitchenFeature {
  icon: string;
  title: string;
}

interface InsideKitchenSectionProps {
  badge: string;
  title: string;
  body: string;
  imageAlt: string;
  features: readonly InsideKitchenFeature[];
}

export function InsideKitchenSection({
  badge,
  title,
  body,
  imageAlt,
  features,
}: InsideKitchenSectionProps) {
  const clipId = useId().replace(/:/g, "");
  const trimmedTitle = title.trim();
  const doorstepMatch = trimmedTitle.match(/^(.*?)\s+(To Your Doorstep)$/i);
  const firstLine = doorstepMatch ? doorstepMatch[1] : "From Our Kitchen";
  const highlightLine = doorstepMatch ? doorstepMatch[2] : "To Your Doorstep";

  return (
    <section
      aria-labelledby="inside-kitchen-heading"
      className="relative bg-primary-red bg-gradient-to-br from-[#C62220] via-[#B71B1A] to-[#981212] text-light-on-primary pt-section-sm pb-20 sm:pt-section-md sm:pb-24 md:py-24 lg:pb-28 overflow-hidden"
    >
      <div className="relative z-10 max-w-7xl mx-auto px-gutter-lg">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Organic Curved Branded Takeaway Visual (~45% width on desktop) */}
          <div className="lg:col-span-5 relative mx-auto w-full max-w-lg lg:max-w-none">
            {/* Decorative Top-Left Yellow Rays */}
            <svg
              aria-hidden="true"
              viewBox="0 0 40 36"
              fill="none"
              className="pointer-events-none absolute -top-3 left-1 sm:-top-4 sm:left-3 w-8 h-7 sm:w-9 sm:h-8 text-primary-yellow z-20 -rotate-12"
            >
              <path
                d="M7 19L15 5M15 24L28 13M19 30L35 28"
                stroke="currentColor"
                strokeWidth="3.8"
                strokeLinecap="round"
              />
            </svg>

            <div className="relative w-full aspect-[4/3]">
              {/* Hidden Responsive SVG ClipPath Matching Organic Shape */}
              <svg aria-hidden="true" width="0" height="0" className="absolute pointer-events-none">
                <defs>
                  <clipPath id={clipId} clipPathUnits="objectBoundingBox">
                    <path d="M0.06,0.22 C0.19,0.12 0.42,0.06 0.68,0.04 C0.87,0.02 0.96,0.08 0.97,0.24 C0.98,0.39 0.94,0.48 0.95,0.61 C0.97,0.77 0.94,0.92 0.77,0.94 C0.56,0.97 0.31,0.98 0.14,0.94 C0.03,0.91 0.02,0.78 0.04,0.63 C0.06,0.49 0.005,0.34 0.06,0.22 Z" />
                  </clipPath>
                </defs>
              </svg>

              {/* Bright Yellow Offset Blob + Crisp White Outline Layer */}
              <svg
                aria-hidden="true"
                viewBox="0 0 400 300"
                preserveAspectRatio="none"
                className="pointer-events-none absolute -inset-3 w-[calc(100%+1.5rem)] h-[calc(100%+1.5rem)]"
              >
                {/* Offset Golden Yellow Shape Behind Image */}
                <g transform="translate(-8 6) scale(1.04 1.01)">
                  <path
                    d="M36,76 C92,38 182,12 282,10 C356,8 388,36 390,82 C392,130 376,154 384,196 C394,244 374,284 308,290 C222,298 122,298 56,284 C12,274 8,236 16,190 C24,148 2,114 36,76 Z"
                    fill="#F5B900"
                  />
                </g>
              </svg>

              {/* Clipped Static Takeaway Photograph */}
              <div
                style={{ clipPath: `url(#${clipId})` }}
                className="relative z-10 w-full h-full bg-[#24130C] shadow-2xl"
              >
                <img
                  src={images.brandingTakeaway}
                  alt={imageAlt}
                  width={1448}
                  height={1086}
                  loading="eager"
                  decoding="async"
                  className="w-full h-full object-cover object-center"
                />
              </div>

              {/* Clean White Organic Contour Border Overlay */}
              <svg
                aria-hidden="true"
                viewBox="0 0 400 300"
                preserveAspectRatio="none"
                fill="none"
                className="pointer-events-none absolute inset-0 w-full h-full z-20"
              >
                <path
                  d="M24,66 C76,36 168,18 272,12 C348,6 384,24 388,72 C392,117 376,144 380,183 C388,231 376,276 308,282 C224,291 124,294 56,282 C12,273 8,234 16,189 C24,147 2,102 24,66 Z"
                  stroke="#FFFFFF"
                  strokeWidth="6"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          </div>

          {/* Right Branded Content & 3 Feature Highlights */}
          <div className="lg:col-span-7 flex flex-col items-start gap-5">
            <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary-yellow text-light-on-secondary font-label text-label-sm shadow-sm">
              <Icon name="chef_hat" className="text-body-md text-[#7A0D0D]" />
              <span>{badge}</span>
            </span>

            <div className="flex flex-col items-start">
              <h2
                id="inside-kitchen-heading"
                className="font-display font-bold text-display-md-mobile sm:text-[2.35rem] lg:text-[2.75rem] leading-[1.08] tracking-tight text-light-on-primary"
              >
                <span className="block">{firstLine}</span>
                <span className="relative inline-block mt-2">
                  {/* Bright Yellow Paint Brush Stroke */}
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 420 76"
                    preserveAspectRatio="none"
                    fill="none"
                    className="pointer-events-none absolute -inset-x-3 -inset-y-1.5 w-[calc(100%+1.5rem)] h-[calc(100%+0.75rem)]"
                  >
                    <path
                      d="M14 22C84 8 242 6 392 14C408 15 418 28 413 43C409 56 396 64 378 65C268 71 108 73 20 64C6 62 1 51 5 39C8 30 9 25 14 22Z"
                      fill="#F5B900"
                    />
                  </svg>

                  {/* Decorative Yellow Accent Strokes Right of Heading */}
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 36 32"
                    fill="none"
                    className="pointer-events-none absolute -top-3 -right-7 sm:-right-9 w-7 h-6 text-primary-yellow"
                  >
                    <path
                      d="M4 13L11 3M13 19L25 10M17 26L31 24"
                      stroke="currentColor"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                    />
                  </svg>

                  <span className="relative z-10 inline-block px-3.5 sm:px-5 py-0.5 font-display font-extrabold italic text-[1.65rem] sm:text-[2.2rem] lg:text-[2.55rem] leading-[1.12] text-[#8B0F0F]">
                    {highlightLine}
                  </span>
                </span>
              </h2>

              {/* White Tapered Curved Underline */}
              <svg
                aria-hidden="true"
                viewBox="0 0 220 14"
                fill="none"
                className="pointer-events-none w-44 sm:w-56 h-3 mt-2.5 ml-6 sm:ml-14 text-light-on-primary"
                preserveAspectRatio="none"
              >
                <path
                  d="M4 10C68 3 152 3 216 9"
                  stroke="currentColor"
                  strokeWidth="3.4"
                  strokeLinecap="round"
                />
              </svg>
            </div>

            <p className="font-body text-body-md sm:text-body-lg leading-relaxed text-light-on-primary/95 max-w-xl text-pretty">
              {body}
            </p>

            {/* Three Horizontally Aligned Feature Highlights */}
            <div className="w-full pt-2 grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-0 sm:divide-x sm:divide-light-on-primary/35 items-center">
              {features.map((feature, index) => (
                <div
                  key={feature.title}
                  className={`flex items-center gap-3 ${
                    index === 0 ? "sm:pr-4" : index === 1 ? "sm:px-4" : "sm:pl-4"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="w-11 h-11 rounded-xl bg-primary-yellow text-[#8B0F0F] shrink-0 flex items-center justify-center shadow-sm"
                  >
                    <Icon name={feature.icon} className="text-title-lg" />
                  </span>
                  <span className="font-title font-bold text-title-sm sm:text-title-md text-light-on-primary leading-tight">
                    {feature.title}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Yellow Accent Curve + Cream Wave Edge */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 w-full overflow-hidden leading-none">
        <svg
          aria-hidden="true"
          viewBox="0 0 1440 108"
          fill="none"
          preserveAspectRatio="none"
          className="w-full h-10 sm:h-14 md:h-16 block"
        >
          {/* Golden Yellow Swoop Behind Right Half of Wave */}
          <path
            d="M520 86C780 96 1080 12 1295 8C1365 7 1412 16 1440 34V108H520V86Z"
            fill="#F5B900"
          />
          {/* Smooth Cream Foreground Wave */}
          <path d="M0 44C215 10 475 74 795 66C1065 60 1245 14 1440 52V108H0V44Z" fill="#FFF9ED" />
        </svg>
      </div>
    </section>
  );
}
