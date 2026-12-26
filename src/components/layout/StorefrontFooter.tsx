import { Link } from "@tanstack/react-router";
import { BrandLogo } from "@/components/common/BrandLogo";
import { Icon } from "@/components/common/Icon";
import { siteContentService } from "@/services/site-content-service";

function FeatureScooterIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="w-5 h-5 shrink-0">
      <circle cx="6.5" cy="17.5" r="2.2" stroke="currentColor" strokeWidth="1.7" />
      <circle cx="17.5" cy="17.5" r="2.2" stroke="currentColor" strokeWidth="1.7" />
      <path
        d="M8.7 17.5H13L15.2 11H12.5M14.5 7.5H17L19 17.5M5 14H10.2V10.5H5V14Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function FeatureClocheIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="w-5 h-5 shrink-0">
      <path
        d="M4.5 16.5H19.5M6 16.5C6 12.2 8.7 9 12 9C15.3 9 18 12.2 18 16.5M12 9V7M10.5 7H13.5"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const EXPLORE_LINKS = [
  { to: "/", label: "Home" },
  { to: "/menu", label: "Menu" },
  { to: "/contact", label: "Contact Us" },
  { to: "/login", label: "Customer Sign In" },
  { to: "/register", label: "Create Account" },
] as const;

const POLICY_LINKS = [
  { to: "/privacy-policy", label: "Privacy Policy" },
  { to: "/terms", label: "Terms & Conditions" },
  { to: "/refund-policy", label: "Cancellation & Refund Policy" },
] as const;

/** Shared deep-crimson House of Munch storefront footer displayed across customer pages. */
export function StorefrontFooter() {
  const currentYear = new Date().getFullYear();
  const branding = siteContentService.getBranding();

  return (
    <footer className="relative bg-[#7A0B0B] bg-gradient-to-br from-[#981111] via-[#7A0B0B] to-[#560505] text-light-on-primary pt-14 sm:pt-16 pb-8 overflow-hidden">
      {/* Top Edge Golden Yellow Organic Waves */}
      <div className="pointer-events-none absolute inset-x-0 top-0 w-full overflow-hidden leading-none">
        <svg
          aria-hidden="true"
          viewBox="0 0 1440 76"
          fill="none"
          preserveAspectRatio="none"
          className="w-full h-8 sm:h-11 md:h-14 block"
        >
          <path d="M0 0H420C325 48 165 18 0 68V0Z" fill="#F5B900" />
          <path d="M1110 0H1440V54C1335 72 1215 36 1110 0Z" fill="#F5B900" />
        </svg>
      </div>

      {/* Decorative Food Line Art (Outer Margins on Large Screens) */}
      <svg
        aria-hidden="true"
        viewBox="0 0 64 64"
        fill="none"
        className="hidden xl:block pointer-events-none absolute bottom-14 -left-2 w-16 h-16 text-light-on-primary/15"
      >
        <path
          d="M12 28C12 18 21 12 32 12C43 12 52 18 52 28H12ZM10 34H54M11 40C15 43 20 38 25 41C30 44 35 38 40 41C45 44 49 39 53 40M13 46H51V50C51 52 47 54 32 54C17 54 13 52 13 50V46Z"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      <svg
        aria-hidden="true"
        viewBox="0 0 64 64"
        fill="none"
        className="hidden xl:block pointer-events-none absolute top-14 right-4 w-16 h-16 text-light-on-primary/15 rotate-12"
      >
        <path
          d="M14 48L30 12L54 40L14 48Z"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <circle cx="31" cy="29" r="3" stroke="currentColor" strokeWidth="1.8" />
        <circle cx="39" cy="36" r="3" stroke="currentColor" strokeWidth="1.8" />
      </svg>

      <svg
        aria-hidden="true"
        viewBox="0 0 56 64"
        fill="none"
        className="hidden xl:block pointer-events-none absolute bottom-14 right-6 w-14 h-16 text-light-on-primary/15"
      >
        <path
          d="M14 28L18 54H38L42 28H14ZM18 28V14M23 28V9M29 28V12M35 28V10M40 28V16"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      <div className="relative z-10 max-w-7xl mx-auto px-gutter-lg">
        {/* Three-Column Layout with Vertical Desktop Separators & Clean Mobile Stacking */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-[minmax(0,1.45fr)_1px_minmax(0,0.85fr)_1px_minmax(0,0.95fr)] gap-8 lg:gap-10 items-start">
          {/* Column 1 — Brand Identity, Description & Trust Badges */}
          <div className="md:col-span-2 lg:col-span-1 flex flex-col items-start">
            <Link
              to="/"
              aria-label="House of Munch Home"
              className="relative inline-flex items-center gap-4 sm:gap-5 group"
            >
              {/* Small Yellow Accent Rays Left of Logo */}
              <svg
                aria-hidden="true"
                viewBox="0 0 28 24"
                fill="none"
                className="pointer-events-none hidden sm:block absolute -top-2.5 -left-4 w-5 h-4 text-primary-yellow"
              >
                <path
                  d="M5 13L10 4M12 16L20 9M14 21L24 19"
                  stroke="currentColor"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                />
              </svg>

              <BrandLogo
                variant="footer"
                compact
                surface="dark"
                className="!w-20 !h-20 sm:!w-24 sm:!h-24 transition-transform duration-state-change group-hover:scale-[1.03]"
              />

              <span
                aria-hidden="true"
                className="w-px h-14 sm:h-16 bg-light-on-primary/45 shrink-0"
              />

              <div className="relative flex flex-col leading-none pt-3">
                <Icon
                  name="chef_hat"
                  className="text-primary-yellow text-headline-sm absolute -top-2.5 right-0 rotate-12"
                />
                <span className="font-display font-bold text-2xl sm:text-[1.75rem] text-light-on-primary tracking-tight">
                  House of
                </span>
                <span className="font-display font-bold text-2xl sm:text-[1.75rem] text-primary-yellow tracking-tight">
                  Munch
                </span>
              </div>
            </Link>

            <p className="font-body text-body-sm text-light-on-primary/85 max-w-md leading-relaxed mt-4 text-pretty">
              {branding.footerBlurb}
            </p>

            {/* Three Outlined Yellow Feature Badges */}
            <div className="flex flex-wrap gap-2.5 sm:gap-3 mt-5">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-primary-yellow/80 bg-[#5C0606]/55">
                <Icon name="verified_user" className="text-primary-yellow text-title-lg" />
                <span className="font-label text-xs leading-tight text-light-on-primary">
                  Secure
                  <br />
                  Payments
                </span>
              </div>

              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-primary-yellow/80 bg-[#5C0606]/55 text-primary-yellow">
                <FeatureScooterIcon />
                <span className="font-label text-xs leading-tight text-light-on-primary">
                  Reliable
                  <br />
                  Delivery
                </span>
              </div>

              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-primary-yellow/80 bg-[#5C0606]/55 text-primary-yellow">
                <FeatureClocheIcon />
                <span className="font-label text-xs leading-tight text-light-on-primary">
                  Freshly
                  <br />
                  Prepared
                </span>
              </div>
            </div>
          </div>

          {/* Vertical Separator 1 (Desktop) */}
          <div
            aria-hidden="true"
            className="hidden lg:block w-px self-stretch bg-light-on-primary/25"
          />

          {/* Column 2 — Explore Links */}
          <nav
            aria-label="Explore links"
            className="border-t border-light-on-primary/20 pt-6 md:border-t-0 md:pt-0 flex flex-col items-start"
          >
            <h2 className="inline-flex items-center gap-2 font-title font-bold text-title-lg text-light-on-primary mb-3.5">
              <Icon name="restaurant" className="text-primary-yellow text-title-md" />
              <span>Explore</span>
            </h2>
            <ul className="flex flex-col gap-1.5 w-full">
              {EXPLORE_LINKS.map((item) => (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    className="inline-flex items-center gap-1.5 py-1.5 font-body text-body-sm text-light-on-primary/90 hover:text-primary-yellow transition-colors duration-state-change"
                  >
                    <Icon
                      name="chevron_right"
                      className="text-light-on-primary/70 text-body-md shrink-0"
                    />
                    <span>{item.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* Vertical Separator 2 (Desktop) */}
          <div
            aria-hidden="true"
            className="hidden lg:block w-px self-stretch bg-light-on-primary/25"
          />

          {/* Column 3 — Policy Links */}
          <nav
            aria-label="Policy links"
            className="border-t border-light-on-primary/20 pt-6 md:border-t-0 md:pt-0 flex flex-col items-start"
          >
            <h2 className="inline-flex items-center gap-2 font-title font-bold text-title-lg text-light-on-primary mb-3.5">
              <Icon name="description" className="text-primary-yellow text-title-md" />
              <span>Policies</span>
            </h2>
            <ul className="flex flex-col gap-1.5 w-full">
              {POLICY_LINKS.map((item) => (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    className="inline-flex items-center gap-1.5 py-1.5 font-body text-body-sm text-light-on-primary/90 hover:text-primary-yellow transition-colors duration-state-change"
                  >
                    <Icon
                      name="chevron_right"
                      className="text-light-on-primary/70 text-body-md shrink-0"
                    />
                    <span>{item.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        {/* Bottom Copyright Row */}
        <div className="mt-8 pt-5 border-t border-light-on-primary/25 flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left font-body text-body-sm text-light-on-primary/85">
          <p>© {currentYear} House of Munch. All rights reserved.</p>
          <p className="inline-flex items-center gap-1.5">
            <span>Made with</span>
            <span aria-hidden="true" className="text-[#FF4B4B]">
              ❤️
            </span>
            <span className="sr-only">love</span>
            <span>in our kitchen</span>
          </p>
        </div>
      </div>
    </footer>
  );
}
