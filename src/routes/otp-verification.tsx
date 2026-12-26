import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { siteContentService } from "@/services/site-content-service";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { storefrontAccountService } from "@/services/storefront-account-service";
import { authService } from "@/services/auth-service";
import { AuthError, validEmail } from "@/components/storefront/AuthForm";
import { Icon } from "@/components/common/Icon";
import { BrandLogo } from "@/components/common/BrandLogo";
export const Route = createFileRoute("/otp-verification")({
  head: () => siteContentService.head("otpVerification"),
  component: Page,
});
function Page() {
  const navigate = useNavigate();
  const [demo] = useState(storefrontAccountService.getOtpDemo);
  const [emailInput, setEmailInput] = useState(demo.email);
  const [digits, setDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const [seconds, setSeconds] = useState(demo.resendSeconds);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  useEffect(() => {
    if (!seconds) return;
    const timer = setTimeout(() => setSeconds((value) => Math.max(0, value - 1)), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);
  function changeDigit(index: number, value: string) {
    if (!/^\d?$/.test(value)) return;
    setDigits((previous) =>
      previous.map((digit, position) => (position === index ? value : digit)),
    );
    setError("");
    if (value) inputs.current[index + 1]?.focus();
  }
  function paste(index: number, text: string) {
    const incoming = text
      .replace(/\D/g, "")
      .slice(0, 6 - index)
      .split("");
    if (!incoming.length) return;
    setDigits((previous) =>
      previous.map((digit, position) =>
        position >= index && position < index + incoming.length
          ? (incoming[position - index] ?? digit)
          : digit,
      ),
    );
    setError("");
    inputs.current[Math.min(5, index + incoming.length)]?.focus();
  }
  function activeEmail(): string {
    return (demo.email || emailInput).trim().toLowerCase();
  }
  async function resend() {
    if (seconds > 0 || submitting) return;
    const email = activeEmail();
    if (!validEmail(email)) {
      setError("Enter your registered email address first.");
      return;
    }
    setError("");
    setSubmitting(true);
    try {
      await authService.requestCustomerEmailOtp(email);
      storefrontAccountService.setPendingEmail(email);
      setSeconds(demo.resendSeconds);
      toast.success("A new OTP has been sent to your email address.");
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Unable to resend OTP right now. Please try again.";
      setError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }
  async function verify() {
    if (submitting) return;
    const email = activeEmail();
    if (!validEmail(email)) {
      setError("Enter your registered email address to verify your OTP.");
      return;
    }
    if (digits.some((digit) => !/^\d$/.test(digit))) {
      setError("Enter all six digits to continue.");
      inputs.current[digits.findIndex((digit) => !digit)]?.focus();
      return;
    }
    setError("");
    setSubmitting(true);
    try {
      await authService.verifyCustomerEmailOtp(email, digits.join(""));
      toast.success("Email address verified.");
      void navigate({ to: "/account" });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "OTP verification failed. Please try again.";
      setError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }
  return (
    <div className="bg-primary-red text-light-on-surface font-body antialiased min-h-screen flex items-center justify-center p-gutter-md sm:p-gutter-lg">
      <main className="w-full max-w-md rounded-2xl bg-light-surface-lowest p-gutter-lg sm:p-gutter-xl shadow-2xl flex flex-col gap-gutter-lg text-center">
        <div className="flex items-center justify-between">
          <Link
            to="/login"
            className="inline-flex items-center gap-gutter-xs py-1 font-label text-label-sm text-light-on-surface-variant hover:text-light-primary"
          >
            <Icon name="arrow_back" className="text-title-md" />
            <span>Back to Sign In</span>
          </Link>
        </div>
        {/* OTP Entry State */}
        <div id="otp-entry" className="flex flex-col items-center gap-gutter-lg">
          <Link to="/" aria-label="House Of Munch" className="inline-flex">
            <BrandLogo variant="auth" compact surface="light" />
          </Link>
          <span className="w-14 h-14 rounded-full bg-primary-yellow text-light-on-secondary flex items-center justify-center">
            <Icon name="mail" className="text-headline-md" />
          </span>
          <div>
            <h1 className="font-headline text-headline-md text-light-on-surface">
              Enter 6-Digit Email OTP
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant mt-gutter-xs">
              {demo.email ? (
                <>
                  Sent to <strong className="text-light-on-surface break-all">{demo.email}</strong>
                </>
              ) : (
                "Enter the 6-digit verification code sent to your registered email address."
              )}
            </p>
          </div>
          {!demo.email && (
            <label className="flex flex-col gap-gutter-xs w-full text-left">
              <span className="font-label text-label-sm text-light-on-surface">
                Registered Email Address
              </span>
              <input
                type="email"
                autoComplete="email"
                required
                value={emailInput}
                onChange={(event) => {
                  setEmailInput(event.target.value);
                  setError("");
                }}
                placeholder="name@example.in"
                className="min-w-0 w-full rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
              />
            </label>
          )}
          <div className="grid grid-cols-6 gap-1.5 sm:gap-gutter-sm w-full">
            {digits.map((digit, index) => (
              <input
                key={index}
                ref={(element) => {
                  inputs.current[index] = element;
                }}
                aria-label={`OTP digit ${index + 1}`}
                aria-invalid={Boolean(error)}
                aria-describedby="otp-verify-hint"
                type="text"
                inputMode="numeric"
                autoComplete={index === 0 ? "one-time-code" : "off"}
                maxLength={1}
                value={digit}
                placeholder="•"
                onChange={(event) => changeDigit(index, event.target.value)}
                onFocus={(event) => event.target.select()}
                onKeyDown={(event) => {
                  if (event.key === "Backspace") {
                    event.preventDefault();
                    if (digit) changeDigit(index, "");
                    else {
                      changeDigit(Math.max(0, index - 1), "");
                      inputs.current[Math.max(0, index - 1)]?.focus();
                    }
                  }
                  if (event.key === "ArrowLeft") inputs.current[index - 1]?.focus();
                  if (event.key === "ArrowRight") inputs.current[index + 1]?.focus();
                  if (event.key === "Enter") void verify();
                }}
                onPaste={(event) => {
                  event.preventDefault();
                  paste(index, event.clipboardData.getData("text"));
                }}
                className={`min-w-0 w-full h-12 text-center rounded-md ${digit ? "border-2 border-primary-red" : "border border-light-outline-variant"} font-headline text-headline-md tabular-nums`}
              />
            ))}
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
            {seconds > 0 ? (
              <>
                Resend OTP in{" "}
                <strong className="text-light-primary">
                  00:{String(seconds).padStart(2, "0")}
                </strong>
              </>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void resend()}
                className="text-light-primary hover:underline disabled:opacity-50"
              >
                Resend OTP
              </button>
            )}
          </p>
          <AuthError message={error} />
          <p id="otp-verify-hint" className="font-body text-body-sm text-light-on-surface-variant">
            OTP codes are verified securely by the backend authentication service.
          </p>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void verify()}
            className="w-full py-gutter-md rounded-full bg-primary-red text-light-on-primary font-label text-label-lg shadow-sm hover:opacity-90 disabled:opacity-60"
          >
            {submitting ? "Verifying..." : "Verify & Continue"}
          </button>
        </div>
      </main>
    </div>
  );
}
