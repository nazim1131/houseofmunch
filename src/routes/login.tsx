import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  FileText,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
  User,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import { siteContentService } from "@/services/site-content-service";
import { AuthError, useAuthForm, validEmail } from "@/components/storefront/AuthForm";
import { sanitizeInternalRedirect } from "@/lib/route-guards";
import { storefrontAccountService } from "@/services/storefront-account-service";
import { authService } from "@/services/auth-service";
import {
  AUTH_INPUT_BASE_CLASS,
  AUTH_PRIMARY_BUTTON_CLASS,
  CustomerAuthShell,
} from "@/components/storefront/CustomerAuthShell";

type AuthMode = "signin" | "forgot" | "reset";

export const Route = createFileRoute("/login")({
  validateSearch: (search: Record<string, unknown>): { redirect?: string } =>
    typeof search["redirect"] === "string" && search["redirect"]
      ? { redirect: search["redirect"] }
      : {},
  head: () => siteContentService.head("login"),
  component: Page,
});

function Page() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<AuthMode>("signin");
  const form = useAuthForm({
    email: "",
    password: "",
    code: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendSeconds, setResendSeconds] = useState(0);
  const [submitError, setSubmitError] = useState("");
  const [statusNote, setStatusNote] = useState("");
  const [needsVerificationEmail, setNeedsVerificationEmail] = useState("");

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = setTimeout(() => setResendSeconds((value) => Math.max(0, value - 1)), 1000);
    return () => clearTimeout(timer);
  }, [resendSeconds]);

  function parseCooldownFromMessage(message: string): number | null {
    const match = /wait\s+(\d+)\s+seconds/i.exec(message);
    if (!match) return null;
    const parsed = Number(match[1]);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }

  function switchMode(next: AuthMode) {
    setMode(next);
    form.setErrors({});
    setSubmitError("");
    setStatusNote("");
    setNeedsVerificationEmail("");
    if (next === "signin") {
      setResendSeconds(0);
    }
  }

  async function submitSignIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const email = (form.values["email"] ?? "").trim().toLowerCase();
    const password = form.values["password"] ?? "";
    const errors: Record<string, string> = {};
    if (!validEmail(email)) errors["email"] = "Enter a valid email address.";
    if (!password) errors["password"] = "Enter your password.";
    form.setErrors(errors);
    if (Object.keys(errors).length) return;

    setSubmitting(true);
    setSubmitError("");
    setNeedsVerificationEmail("");
    try {
      await authService.loginCustomer(email, password);
      toast.success("Signed in successfully.");
      const rawRedirect =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search).get("redirect")
          : undefined;
      const target = sanitizeInternalRedirect(rawRedirect, "customer") ?? "/account";
      void navigate({ to: target as never });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Unable to sign in right now. Please try again.";
      setSubmitError(message);
      if (message.toLowerCase().includes("verify your email")) {
        setNeedsVerificationEmail(email);
      }
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  async function submitForgot(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const email = (form.values["email"] ?? "").trim().toLowerCase();
    const errors: Record<string, string> = {};
    if (!validEmail(email)) errors["email"] = "Enter your registered email address.";
    form.setErrors(errors);
    if (Object.keys(errors).length) return;

    setSubmitting(true);
    setSubmitError("");
    setStatusNote("");
    try {
      const response = await authService.requestPasswordReset(email);
      setMode("reset");
      setResendSeconds(response?.cooldownSeconds ?? 60);
      setStatusNote(
        response?.message ||
          "If a verified customer account exists with this email address, a 6-digit password reset code has been sent.",
      );
      toast.success("Password reset instructions sent.");
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Unable to request a password reset right now. Please try again.";
      const waitSeconds = parseCooldownFromMessage(message);
      if (waitSeconds !== null) {
        setResendSeconds(waitSeconds);
      }
      setSubmitError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  async function resendResetOtp() {
    if (resendSeconds > 0 || resending || submitting) return;
    const email = (form.values["email"] ?? "").trim().toLowerCase();
    if (!validEmail(email)) {
      form.setErrors({ ...form.errors, email: "Enter a valid registered email address first." });
      setSubmitError("Enter your registered email address to resend the reset code.");
      return;
    }

    setResending(true);
    setSubmitError("");
    try {
      const response = await authService.requestPasswordReset(email);
      setResendSeconds(response?.cooldownSeconds ?? 60);
      setStatusNote(
        response?.message ||
          "If a verified customer account exists with this email address, a new password reset code has been sent.",
      );
      toast.success("A new password reset OTP has been sent if your account is eligible.");
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Unable to resend password reset OTP right now. Please try again.";
      const waitSeconds = parseCooldownFromMessage(message);
      if (waitSeconds !== null) {
        setResendSeconds(waitSeconds);
      }
      setSubmitError(message);
      toast.error(message);
    } finally {
      setResending(false);
    }
  }

  async function submitReset(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const email = (form.values["email"] ?? "").trim().toLowerCase();
    const code = (form.values["code"] ?? "").trim();
    const newPassword = form.values["newPassword"] ?? "";
    const confirmPassword = form.values["confirmPassword"] ?? "";

    const errors: Record<string, string> = {};
    if (!validEmail(email)) errors["email"] = "Enter a valid email address.";
    if (!/^\d{6}$/.test(code)) errors["code"] = "Enter the 6-digit reset code.";
    if (newPassword.length < 8)
      errors["newPassword"] = "New password must be at least 8 characters long.";
    if (confirmPassword !== newPassword) errors["confirmPassword"] = "Passwords do not match.";
    form.setErrors(errors);
    if (Object.keys(errors).length) return;

    setSubmitting(true);
    setSubmitError("");
    try {
      await authService.resetPassword({
        email,
        code,
        newPassword,
        confirmPassword,
      });
      form.setValues((prev) => ({
        ...prev,
        email,
        code: "",
        newPassword: "",
        confirmPassword: "",
      }));
      switchMode("signin");
      setStatusNote("Password updated. Sign in with your new password.");
      toast.success("Password updated successfully.");
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Unable to reset password right now. Please try again.";
      setSubmitError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <CustomerAuthShell
      heading={
        <>
          <span className="text-white">Welcome </span>
          <span className="text-primary-yellow">Back!</span>
        </>
      }
      subtitle="Sign in with your verified email address and password to order fresh dishes and track your kitchen prep live."
    >
      {mode === "signin" && (
        <>
          <div className="flex items-start gap-3.5">
            <span
              aria-hidden="true"
              className="w-11 h-11 rounded-full bg-[#be1512] text-white flex items-center justify-center shrink-0 shadow-xs mt-0.5"
            >
              <User className="w-5 h-5" />
            </span>
            <div>
              <h2 className="font-display text-2xl sm:text-[28px] font-extrabold text-[#1f120c] leading-tight">
                Sign In with Email
              </h2>
              <p className="font-body text-xs sm:text-sm text-[#6f5d54] mt-0.5">
                Email verification is required once during account registration.
              </p>
            </div>
          </div>

          {statusNote && (
            <p
              role="status"
              className="rounded-xl border border-[#e7dbc9] bg-[#fcf4e6] px-4 py-2.5 font-body text-xs sm:text-sm text-[#23150e]"
            >
              {statusNote}
            </p>
          )}

          <form
            noValidate
            onSubmit={(event) => void submitSignIn(event)}
            className="flex flex-col gap-4"
          >
            <label className="flex flex-col gap-1.5">
              <span className="inline-flex items-center gap-1.5 font-label text-xs sm:text-sm font-bold text-[#1f120c]">
                <Mail className="w-4 h-4 text-[#be1512] shrink-0" aria-hidden="true" />
                <span>Email Address</span>
              </span>
              <input
                type="email"
                autoComplete="email"
                required
                placeholder="name@example.in"
                className={AUTH_INPUT_BASE_CLASS}
                {...form.bind("email", "Email Address")}
              />
              <AuthError id={form.errorId("email")} message={form.errors["email"]} />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="inline-flex items-center gap-1.5 font-label text-xs sm:text-sm font-bold text-[#1f120c]">
                <Lock className="w-4 h-4 text-[#be1512] shrink-0" aria-hidden="true" />
                <span>Password</span>
              </span>
              <div className="relative flex items-center">
                <input
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  placeholder="••••••••"
                  className={`${AUTH_INPUT_BASE_CLASS} pr-12`}
                  {...form.bind("password", "Password")}
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-1.5 min-w-10 min-h-10 inline-flex items-center justify-center rounded-lg text-[#6f5d54] hover:text-[#1f120c] transition"
                >
                  {showPassword ? (
                    <EyeOff className="w-5 h-5" aria-hidden="true" />
                  ) : (
                    <Eye className="w-5 h-5" aria-hidden="true" />
                  )}
                </button>
              </div>
              <AuthError id={form.errorId("password")} message={form.errors["password"]} />
            </label>

            <div className="flex items-center justify-end -mt-1">
              <button
                type="button"
                onClick={() => switchMode("forgot")}
                className="min-h-9 inline-flex items-center px-1 font-label text-xs sm:text-sm font-semibold text-[#be1512] hover:underline"
              >
                Forgot Password?
              </button>
            </div>

            <AuthError message={submitError} />

            {needsVerificationEmail && (
              <button
                type="button"
                onClick={() => {
                  storefrontAccountService.setPendingEmail(needsVerificationEmail);
                  void navigate({ to: "/otp-verification" });
                }}
                className="text-left font-label text-xs sm:text-sm font-semibold text-[#be1512] hover:underline"
              >
                Verify {needsVerificationEmail} via Email OTP →
              </button>
            )}

            <button type="submit" disabled={submitting} className={AUTH_PRIMARY_BUTTON_CLASS}>
              <span>{submitting ? "Signing In..." : "Sign In"}</span>
              <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </button>
          </form>
        </>
      )}

      {mode === "forgot" && (
        <>
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => switchMode("signin")}
              className="inline-flex items-center gap-1.5 py-1 font-label text-xs sm:text-sm font-semibold text-[#6f5d54] hover:text-[#be1512] w-fit"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Back to Sign In</span>
            </button>
            <h2 className="font-display text-2xl font-extrabold text-[#1f120c]">Reset Password</h2>
            <p className="font-body text-xs sm:text-sm text-[#6f5d54]">
              Enter your registered email address to receive a 6-digit password reset code.
            </p>
          </div>
          <form
            noValidate
            onSubmit={(event) => void submitForgot(event)}
            className="flex flex-col gap-4"
          >
            <label className="flex flex-col gap-1.5">
              <span className="inline-flex items-center gap-1.5 font-label text-xs sm:text-sm font-bold text-[#1f120c]">
                <Mail className="w-4 h-4 text-[#be1512] shrink-0" aria-hidden="true" />
                <span>Email Address</span>
              </span>
              <input
                type="email"
                autoComplete="email"
                required
                placeholder="name@example.in"
                className={AUTH_INPUT_BASE_CLASS}
                {...form.bind("email", "Email Address")}
              />
              <AuthError id={form.errorId("email")} message={form.errors["email"]} />
            </label>
            <AuthError message={submitError} />
            <button type="submit" disabled={submitting} className={AUTH_PRIMARY_BUTTON_CLASS}>
              <span>{submitting ? "Sending Reset Code..." : "Send Reset Code"}</span>
              <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => switchMode("reset")}
              className="font-label text-xs sm:text-sm font-semibold text-[#be1512] hover:underline text-center"
            >
              Already have a reset code?
            </button>
          </form>
        </>
      )}

      {mode === "reset" && (
        <>
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => switchMode("signin")}
              className="inline-flex items-center gap-1.5 py-1 font-label text-xs sm:text-sm font-semibold text-[#6f5d54] hover:text-[#be1512] w-fit"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Back to Sign In</span>
            </button>
            <h2 className="font-display text-2xl font-extrabold text-[#1f120c]">
              Enter Reset Code
            </h2>
            <p className="font-body text-xs sm:text-sm text-[#6f5d54]">
              Enter the 6-digit code sent to your email and choose a new password.
            </p>
          </div>
          {statusNote && (
            <p
              role="status"
              className="rounded-xl border border-[#e7dbc9] bg-[#fcf4e6] px-4 py-2.5 font-body text-xs sm:text-sm text-[#23150e]"
            >
              {statusNote}
            </p>
          )}
          <form
            noValidate
            onSubmit={(event) => void submitReset(event)}
            className="flex flex-col gap-3.5"
          >
            <label className="flex flex-col gap-1">
              <span className="font-label text-xs font-bold text-[#1f120c]">Email Address</span>
              <input
                type="email"
                autoComplete="email"
                required
                placeholder="name@example.in"
                className={AUTH_INPUT_BASE_CLASS}
                {...form.bind("email", "Email Address")}
              />
              <AuthError id={form.errorId("email")} message={form.errors["email"]} />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-xs font-bold text-[#1f120c]">
                6-Digit Reset Code
              </span>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                placeholder="123456"
                className={`${AUTH_INPUT_BASE_CLASS} tabular-nums`}
                {...form.bind("code", "6-Digit Reset Code")}
              />
              <AuthError id={form.errorId("code")} message={form.errors["code"]} />
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="font-body text-xs text-[#6f5d54] tabular-nums">
                  {resendSeconds > 0
                    ? `Resend available in 00:${String(resendSeconds).padStart(2, "0")}`
                    : "Need a new reset code?"}
                </span>
                <button
                  type="button"
                  disabled={resendSeconds > 0 || resending || submitting}
                  onClick={() => void resendResetOtp()}
                  className="min-h-9 inline-flex items-center px-2 font-label text-xs sm:text-sm font-semibold text-[#be1512] hover:underline disabled:opacity-50 disabled:no-underline"
                >
                  {resending
                    ? "Resending..."
                    : resendSeconds > 0
                      ? `Resend OTP (00:${String(resendSeconds).padStart(2, "0")})`
                      : "Resend OTP"}
                </button>
              </div>
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-xs font-bold text-[#1f120c]">New Password</span>
              <div className="relative flex items-center">
                <input
                  type={showNewPassword ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  placeholder="At least 8 characters"
                  className={`${AUTH_INPUT_BASE_CLASS} pr-12`}
                  {...form.bind("newPassword", "New Password")}
                />
                <button
                  type="button"
                  aria-label={showNewPassword ? "Hide new password" : "Show new password"}
                  aria-pressed={showNewPassword}
                  onClick={() => setShowNewPassword((prev) => !prev)}
                  className="absolute right-1.5 min-w-10 min-h-10 inline-flex items-center justify-center rounded-lg text-[#6f5d54] hover:text-[#1f120c]"
                >
                  {showNewPassword ? (
                    <EyeOff className="w-5 h-5" aria-hidden="true" />
                  ) : (
                    <Eye className="w-5 h-5" aria-hidden="true" />
                  )}
                </button>
              </div>
              <AuthError id={form.errorId("newPassword")} message={form.errors["newPassword"]} />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-xs font-bold text-[#1f120c]">
                Confirm New Password
              </span>
              <div className="relative flex items-center">
                <input
                  type={showConfirmPassword ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  placeholder="Re-enter your new password"
                  className={`${AUTH_INPUT_BASE_CLASS} pr-12`}
                  {...form.bind("confirmPassword", "Confirm New Password")}
                />
                <button
                  type="button"
                  aria-label={
                    showConfirmPassword ? "Hide confirm new password" : "Show confirm new password"
                  }
                  aria-pressed={showConfirmPassword}
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  className="absolute right-1.5 min-w-10 min-h-10 inline-flex items-center justify-center rounded-lg text-[#6f5d54] hover:text-[#1f120c]"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="w-5 h-5" aria-hidden="true" />
                  ) : (
                    <Eye className="w-5 h-5" aria-hidden="true" />
                  )}
                </button>
              </div>
              <AuthError
                id={form.errorId("confirmPassword")}
                message={form.errors["confirmPassword"]}
              />
            </label>

            <AuthError message={submitError} />

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 sm:py-3.5 rounded-full bg-gradient-to-b from-[#d11913] to-[#b0130e] text-white font-label text-sm sm:text-base font-bold shadow-[0_6px_16px_rgba(176,19,14,0.28)] hover:brightness-95 transition disabled:opacity-60"
            >
              {submitting ? "Updating Password..." : "Reset Password"}
            </button>
          </form>
        </>
      )}

      {/* OR Divider */}
      <div className="flex items-center gap-3 my-0.5">
        <span className="flex-1 h-px bg-[#e7e1d8]" />
        <span className="px-3 py-0.5 rounded-full bg-[#f0ece6] font-label text-xs font-semibold text-[#6f5d54]">
          OR
        </span>
        <span className="flex-1 h-px bg-[#e7e1d8]" />
      </div>

      {/* Create Account Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="font-body text-xs sm:text-sm text-[#5c4b43]">New to House of Munch?</span>
        <Link
          to="/register"
          className="inline-flex items-center justify-center gap-1.5 px-5 py-2 rounded-full border border-[#f5b900] bg-[#fffaf0] hover:bg-[#fef3d6] text-[#b9150e] font-label text-xs sm:text-sm font-bold transition whitespace-nowrap"
        >
          <UserPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Create Account</span>
        </Link>
      </div>

      {/* Legal Links Footer Inside Login Card */}
      <nav
        aria-label="Legal policies"
        className="rounded-xl bg-[#fcf4e6] border border-[#f3e4cb] px-3 sm:px-3.5 py-2.5 flex flex-wrap sm:flex-nowrap items-center justify-center sm:justify-between gap-x-2 gap-y-2 font-body text-[11px] lg:text-xs text-[#4f423a]"
      >
        <Link
          to="/privacy-policy"
          className="inline-flex items-center gap-1.5 hover:text-[#be1512] transition whitespace-nowrap"
        >
          <ShieldCheck className="w-3.5 h-3.5 text-[#c81e1e] shrink-0" aria-hidden="true" />
          <span>Privacy Policy</span>
        </Link>
        <span aria-hidden="true" className="hidden sm:inline text-[#dfcca9]">
          |
        </span>
        <Link
          to="/terms"
          className="inline-flex items-center gap-1.5 hover:text-[#be1512] transition whitespace-nowrap"
        >
          <FileText className="w-3.5 h-3.5 text-[#c81e1e] shrink-0" aria-hidden="true" />
          <span>Terms &amp; Conditions</span>
        </Link>
        <span aria-hidden="true" className="hidden sm:inline text-[#dfcca9]">
          |
        </span>
        <Link
          to="/refund-policy"
          className="inline-flex items-center gap-1.5 hover:text-[#be1512] transition whitespace-nowrap"
        >
          <RefreshCw className="w-3.5 h-3.5 text-[#c81e1e] shrink-0" aria-hidden="true" />
          <span>Cancellation &amp; Refund Policy</span>
        </Link>
      </nav>
    </CustomerAuthShell>
  );
}
