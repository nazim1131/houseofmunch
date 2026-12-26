import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useId, useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  User,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import { siteContentService } from "@/services/site-content-service";
import { AuthError, useAuthForm, validEmail } from "@/components/storefront/AuthForm";
import { storefrontAccountService } from "@/services/storefront-account-service";
import { authService } from "@/services/auth-service";
import {
  AUTH_INPUT_BASE_CLASS,
  AUTH_PRIMARY_BUTTON_CLASS,
  CustomerAuthShell,
} from "@/components/storefront/CustomerAuthShell";

export const Route = createFileRoute("/register")({
  head: () => siteContentService.head("register"),
  component: Page,
});

/** Normalizes 10-digit or +91/0-prefixed Indian mobile numbers into +91XXXXXXXXXX. */
function normalizeIndianMobile(raw: string): string | null {
  const stripped = raw.replace(/[\s().-]+/g, "");
  const without00 = stripped.startsWith("00") ? `+${stripped.slice(2)}` : stripped;
  if (/^[6-9]\d{9}$/.test(without00)) return `+91${without00}`;
  if (/^0([6-9]\d{9})$/.test(without00)) return `+91${without00.slice(1)}`;
  if (/^\+91([6-9]\d{9})$/.test(without00)) return without00;
  if (/^91([6-9]\d{9})$/.test(without00)) return `+${without00}`;
  return null;
}

function Page() {
  const navigate = useNavigate();
  const baseId = useId();
  const form = useAuthForm({
    name: "",
    email: "",
    phone: "",
    password: "",
    confirmPassword: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    const errors: Record<string, string> = {};
    const name = (form.values["name"] ?? "").trim();
    const email = (form.values["email"] ?? "").trim().toLowerCase();
    const rawPhone = (form.values["phone"] ?? "").trim();
    const normalizedPhone = normalizeIndianMobile(rawPhone);
    const password = form.values["password"] ?? "";
    const confirmPassword = form.values["confirmPassword"] ?? "";

    if (!name) errors["name"] = "Enter your full name.";
    if (!validEmail(email)) errors["email"] = "Enter a valid email address.";
    if (!normalizedPhone) {
      errors["phone"] = "Enter a valid 10-digit Indian mobile number.";
    }
    if (password.length < 8) errors["password"] = "Password must be at least 8 characters long.";
    if (confirmPassword !== password) errors["confirmPassword"] = "Passwords do not match.";

    form.setErrors(errors);
    if (Object.keys(errors).length || !normalizedPhone) return;

    setSubmitting(true);
    setSubmitError("");
    try {
      await authService.registerCustomer({
        name,
        email,
        phone: normalizedPhone,
        password,
        confirmPassword,
      });
      storefrontAccountService.setPendingEmail(email);
      toast.success("Verification OTP sent to your email address.");
      void navigate({ to: "/otp-verification" });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Unable to register right now. Please try again.";
      setSubmitError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  const nameId = `${baseId}-name`;
  const emailId = `${baseId}-email`;
  const phoneId = `${baseId}-phone`;
  const passwordId = `${baseId}-password`;
  const confirmPasswordId = `${baseId}-confirm-password`;

  const rowClass =
    "grid grid-cols-1 sm:grid-cols-[152px_minmax(0,1fr)] lg:grid-cols-[164px_minmax(0,1fr)] sm:items-center gap-1.5 sm:gap-3";
  const labelClass =
    "inline-flex items-center gap-2 font-label text-xs sm:text-sm font-bold text-[#1f120c]";

  return (
    <CustomerAuthShell
      heading={
        <>
          <span className="block text-white">Join the</span>
          <span className="block text-primary-yellow">Munch Club!</span>
        </>
      }
      subtitle="Create your account once, save your delivery addresses, and check out in seconds."
      rightPanelClassName="px-6 sm:px-9 lg:px-10 py-7 sm:py-9 gap-4"
    >
      {/* Header */}
      <div className="flex items-start gap-3.5">
        <span
          aria-hidden="true"
          className="w-12 h-12 rounded-2xl bg-[#fdeceb] text-[#be1512] flex items-center justify-center shrink-0 mt-0.5"
        >
          <UserPlus className="w-6 h-6" />
        </span>
        <div>
          <h2 className="font-display text-2xl sm:text-[26px] font-extrabold text-[#1f120c] leading-tight">
            Create Customer Account
          </h2>
          <p className="font-body text-xs sm:text-sm text-[#6f5d54] mt-0.5">
            Verify your email address via OTP to activate your account.
          </p>
        </div>
      </div>

      {/* Registration Form */}
      <form
        noValidate
        onSubmit={(event) => void submit(event)}
        className="flex flex-col gap-3.5 mt-1"
      >
        <div className={rowClass}>
          <label htmlFor={nameId} className={labelClass}>
            <User className="w-4 h-4 text-[#be1512] shrink-0" aria-hidden="true" />
            <span>Full Name</span>
          </label>
          <input
            id={nameId}
            type="text"
            autoComplete="name"
            required
            placeholder="Enter your full name"
            className={AUTH_INPUT_BASE_CLASS}
            {...form.bind("name", "Full Name")}
          />
          {form.errors["name"] && (
            <div className="sm:col-start-2">
              <AuthError id={form.errorId("name")} message={form.errors["name"]} />
            </div>
          )}
        </div>

        <div className={rowClass}>
          <label htmlFor={emailId} className={labelClass}>
            <Mail className="w-4 h-4 text-[#be1512] shrink-0" aria-hidden="true" />
            <span>Email Address</span>
          </label>
          <input
            id={emailId}
            type="email"
            autoComplete="email"
            required
            placeholder="name@example.in"
            className={AUTH_INPUT_BASE_CLASS}
            {...form.bind("email", "Email Address")}
          />
          {form.errors["email"] && (
            <div className="sm:col-start-2">
              <AuthError id={form.errorId("email")} message={form.errors["email"]} />
            </div>
          )}
        </div>

        <div className={rowClass}>
          <label htmlFor={phoneId} className={labelClass}>
            <Phone className="w-4 h-4 text-[#be1512] shrink-0" aria-hidden="true" />
            <span>Mobile Number</span>
          </label>
          <div className="flex items-center rounded-xl border border-[#e5dfd5] bg-[#faf9f7] focus-within:border-[#be1512] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#be1512]/15 transition overflow-hidden">
            <div className="relative inline-flex items-center border-r border-[#e5dfd5] shrink-0">
              <select
                aria-label="Country code"
                value="+91"
                onChange={() => {}}
                className="appearance-none bg-transparent pl-3.5 pr-7 py-3 font-label text-sm font-bold text-[#1f120c] focus:outline-none cursor-default"
              >
                <option value="+91">+91</option>
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-2 w-3.5 h-3.5 text-[#5c4b43]"
                aria-hidden="true"
              />
            </div>
            <input
              id={phoneId}
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              maxLength={14}
              required
              placeholder="Enter 10-digit mobile number"
              className="min-w-0 flex-1 bg-transparent px-3.5 py-3 font-body text-sm sm:text-[15px] text-[#1f120c] placeholder:text-[#8c7e74] focus:outline-none"
              {...form.bind("phone", "Mobile Number")}
            />
          </div>
          {form.errors["phone"] && (
            <div className="sm:col-start-2">
              <AuthError id={form.errorId("phone")} message={form.errors["phone"]} />
            </div>
          )}
        </div>

        <div className={rowClass}>
          <label htmlFor={passwordId} className={labelClass}>
            <Lock className="w-4 h-4 text-[#be1512] shrink-0" aria-hidden="true" />
            <span>Password</span>
          </label>
          <div className="relative flex items-center">
            <input
              id={passwordId}
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              placeholder="At least 8 characters"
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
          {form.errors["password"] && (
            <div className="sm:col-start-2">
              <AuthError id={form.errorId("password")} message={form.errors["password"]} />
            </div>
          )}
        </div>

        <div className={rowClass}>
          <label htmlFor={confirmPasswordId} className={labelClass}>
            <Lock className="w-4 h-4 text-[#be1512] shrink-0" aria-hidden="true" />
            <span>Confirm Password</span>
          </label>
          <div className="relative flex items-center">
            <input
              id={confirmPasswordId}
              type={showConfirmPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              placeholder="Re-enter your password"
              className={`${AUTH_INPUT_BASE_CLASS} pr-12`}
              {...form.bind("confirmPassword", "Confirm Password")}
            />
            <button
              type="button"
              aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
              aria-pressed={showConfirmPassword}
              onClick={() => setShowConfirmPassword((prev) => !prev)}
              className="absolute right-1.5 min-w-10 min-h-10 inline-flex items-center justify-center rounded-lg text-[#6f5d54] hover:text-[#1f120c] transition"
            >
              {showConfirmPassword ? (
                <EyeOff className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Eye className="w-5 h-5" aria-hidden="true" />
              )}
            </button>
          </div>
          {form.errors["confirmPassword"] && (
            <div className="sm:col-start-2">
              <AuthError
                id={form.errorId("confirmPassword")}
                message={form.errors["confirmPassword"]}
              />
            </div>
          )}
        </div>

        <AuthError message={submitError} />

        <button type="submit" disabled={submitting} className={`${AUTH_PRIMARY_BUTTON_CLASS} mt-1`}>
          <span>{submitting ? "Creating Account..." : "Continue & Verify Email"}</span>
          <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
        </button>
      </form>

      {/* OR Divider */}
      <div className="flex items-center gap-3">
        <span className="flex-1 h-px bg-[#e7e1d8]" />
        <span className="px-3 py-0.5 rounded-full bg-[#f0ece6] font-label text-xs font-semibold text-[#6f5d54]">
          OR
        </span>
        <span className="flex-1 h-px bg-[#e7e1d8]" />
      </div>

      {/* Sign In Link Row */}
      <div className="flex items-center justify-between gap-3">
        <span className="font-body text-xs sm:text-sm text-[#5c4b43]">Already registered?</span>
        <Link
          to="/login"
          className="font-label text-sm sm:text-[15px] font-bold text-[#be1512] hover:underline"
        >
          Sign In
        </Link>
      </div>

      {/* Legal Information Banner */}
      <div className="rounded-xl bg-[#fcf4e6] border border-[#f3e4cb] px-4 py-3 flex items-center gap-3">
        <ShieldCheck className="w-5 h-5 text-[#be1512] shrink-0" aria-hidden="true" />
        <p className="font-body text-xs sm:text-[13px] text-[#4f423a] leading-relaxed">
          Review our{" "}
          <Link to="/privacy-policy" className="text-[#be1512] font-bold hover:underline">
            Privacy Policy
          </Link>
          ,{" "}
          <Link to="/terms" className="text-[#be1512] font-bold hover:underline">
            Terms &amp; Conditions
          </Link>
          , and{" "}
          <Link to="/refund-policy" className="text-[#be1512] font-bold hover:underline">
            Cancellation &amp; Refund Policy
          </Link>
          .
        </p>
      </div>
    </CustomerAuthShell>
  );
}
