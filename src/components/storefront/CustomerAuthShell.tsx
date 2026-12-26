import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { BrandLogo } from "@/components/common/BrandLogo";
import { images } from "@/lib/images";
import {
  SignInLeftPanelWave,
  SignInOuterFoodDoodles,
  SignInPageCornerWaves,
  SignInYellowStrokes,
} from "@/components/storefront/SignInDecorations";

export const AUTH_INPUT_BASE_CLASS =
  "min-w-0 w-full rounded-xl border border-[#e5dfd5] bg-[#faf9f7] px-4 py-3 font-body text-sm sm:text-[15px] text-[#1f120c] placeholder:text-[#8c7e74] focus:border-[#be1512] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#be1512]/15 transition";

export const AUTH_PRIMARY_BUTTON_CLASS =
  "w-full py-3 sm:py-3.5 rounded-full bg-gradient-to-b from-[#d11913] to-[#b0130e] text-white font-label text-sm sm:text-base font-bold shadow-[0_6px_16px_rgba(176,19,14,0.28)] hover:brightness-95 transition inline-flex items-center justify-center gap-2 disabled:opacity-60";

interface CustomerAuthShellProps {
  heading: ReactNode;
  subtitle: string;
  children: ReactNode;
  rightPanelClassName?: string;
}

/**
 * Shared two-panel authentication shell for Customer Sign In and Create Account.
 * Renders the crimson page backdrop, corner waves, food doodles, and branded left panel.
 */
export function CustomerAuthShell({
  heading,
  subtitle,
  children,
  rightPanelClassName = "px-6 sm:px-10 lg:px-12 py-8 sm:py-10 gap-5",
}: CustomerAuthShellProps) {
  return (
    <div className="min-h-screen w-full bg-gradient-to-br from-[#c61a14] via-[#b81611] to-[#9b120d] text-[#1f120c] font-body antialiased relative overflow-x-hidden flex items-center justify-center p-4 sm:p-6 lg:p-10">
      <SignInPageCornerWaves />
      <SignInOuterFoodDoodles />

      <main
        id="main-content"
        tabIndex={-1}
        className="relative z-10 w-full max-w-[1020px] rounded-[28px] bg-white shadow-[0_24px_60px_rgba(45,8,6,0.38)] overflow-hidden grid grid-cols-1 md:grid-cols-12"
      >
        {/* Left Crimson Branding Panel */}
        <div className="md:col-span-5 bg-gradient-to-b from-[#d31a12] via-[#b9150e] to-[#9e110c] relative overflow-hidden flex flex-col items-center justify-between pt-8 sm:pt-10 pb-0 px-6 sm:px-8 text-center">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-12 -left-12 w-48 h-48 rounded-full bg-[#ff4b3a]/20"
          />

          <div className="flex flex-col items-center w-full relative z-10">
            <Link to="/" className="relative inline-flex flex-col items-center group">
              <div className="relative inline-flex items-center justify-center">
                <BrandLogo
                  variant="auth"
                  surface="red"
                  className="w-28 h-28 sm:w-36 sm:h-36 shadow-[0_10px_28px_rgba(0,0,0,0.22)] transition-transform group-hover:scale-[1.02]"
                />
                <SignInYellowStrokes className="absolute -top-2 -right-5 w-6 h-6" />
              </div>
              <span className="font-display text-lg sm:text-xl font-bold text-white tracking-tight mt-3">
                House of Munch
              </span>
            </Link>

            <div className="relative inline-flex items-center justify-center mt-4">
              <h1 className="font-display text-3xl sm:text-[36px] font-extrabold tracking-tight leading-tight">
                {heading}
              </h1>
              <SignInYellowStrokes className="-mt-6 ml-1.5" />
            </div>

            <p className="font-body text-xs sm:text-sm text-white/90 leading-relaxed max-w-[300px] mt-2.5">
              {subtitle}
            </p>
          </div>

          <div className="relative w-full flex items-end justify-center pt-5 pb-2 z-10">
            <div className="relative inline-flex items-center justify-center">
              <SignInYellowStrokes className="absolute left-1 top-3 -rotate-90 w-5 h-5" />
              <img
                src={images.signInBurger}
                alt="House of Munch Burger and Fries"
                width={640}
                height={340}
                decoding="async"
                className="relative z-10 w-60 sm:w-[270px] max-w-full h-auto object-contain select-none drop-shadow-[0_12px_18px_rgba(0,0,0,0.28)]"
              />
            </div>
          </div>

          <SignInLeftPanelWave />
        </div>

        {/* Right White Auth Form Card */}
        <div
          className={`md:col-span-7 bg-white flex flex-col justify-center ${rightPanelClassName}`}
        >
          {children}
        </div>
      </main>
    </div>
  );
}
