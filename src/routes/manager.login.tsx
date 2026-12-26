import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Icon } from "@/components/common/Icon";
import { BrandLogo } from "@/components/common/BrandLogo";
import { authService } from "@/services/auth-service";
import { sanitizeInternalRedirect } from "@/lib/route-guards";
import { privateHead } from "@/lib/seo";

export const Route = createFileRoute("/manager/login")({
  validateSearch: (search: Record<string, unknown>): { redirect?: string } =>
    typeof search["redirect"] === "string" && search["redirect"]
      ? { redirect: search["redirect"] }
      : {},
  head: () =>
    privateHead(
      "Manager Login — House of Munch",
      "Sign-in for authorized House of Munch shift managers.",
    ),
  component: ManagerLogin,
});

function ManagerLogin() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [emailError, setEmailError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [authError, setAuthError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const emailMessage = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
      ? ""
      : "Enter a valid staff email address.";
    const passwordMessage =
      password.length >= 8 ? "" : "Enter a password with at least 8 characters.";
    setEmailError(emailMessage);
    setPasswordError(passwordMessage);
    setAuthError("");
    if (emailMessage || passwordMessage) return;

    setSubmitting(true);
    try {
      await authService.loginManager(email.trim(), password);
      toast.success("Signed in to Manager Portal.");
      const rawRedirect =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search).get("redirect")
          : undefined;
      const target = sanitizeInternalRedirect(rawRedirect, "manager") ?? "/manager/dashboard";
      void navigate({ to: target as never });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to sign in. Please verify your credentials and try again.";
      setAuthError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="bg-light-surface text-light-on-surface font-body antialiased min-h-screen flex items-center justify-center p-gutter-lg">
      <main className="w-full max-w-md rounded-2xl bg-light-surface-lowest p-gutter-xl shadow-xl border-2 border-primary-yellow flex flex-col gap-gutter-lg">
        <div className="flex flex-col items-center text-center gap-gutter-sm">
          <BrandLogo variant="auth" surface="light" />
          <div>
            <span className="px-gutter-md py-gutter-xs rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm">
              Authorized Staff • Store Manager
            </span>
            <h1 className="font-headline text-headline-md text-light-on-surface mt-gutter-sm">
              Manager Portal Login
            </h1>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Role-scoped access for shift managers. Owner-level billing &amp; security are
              restricted.
            </p>
          </div>
        </div>
        <form noValidate onSubmit={(e) => void signIn(e)} className="flex flex-col gap-gutter-md">
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm">Manager Staff Email</span>
            <input
              type="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="manager@houseofmunch.in"
              aria-invalid={Boolean(emailError)}
              aria-describedby={emailError ? "email-error" : undefined}
              className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
            />
            {emailError && (
              <span id="email-error" role="alert" className="text-error text-body-sm">
                {emailError}
              </span>
            )}
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm">Password</span>
            <div className="relative flex items-center">
              <input
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="••••••••"
                aria-invalid={Boolean(passwordError)}
                aria-describedby={passwordError ? "password-error" : undefined}
                className="w-full rounded-md border border-light-outline-variant pl-gutter-md pr-11 py-gutter-sm font-body text-body-md"
              />
              <button
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-1 min-w-11 min-h-11 inline-flex items-center justify-center rounded-md text-light-on-surface-variant hover:text-light-on-surface"
              >
                <Icon
                  name={showPassword ? "visibility_off" : "visibility"}
                  className="text-title-lg"
                />
              </button>
            </div>
            {passwordError && (
              <span id="password-error" role="alert" className="text-error text-body-sm">
                {passwordError}
              </span>
            )}
          </label>
          {authError && (
            <p role="alert" className="text-error text-body-sm">
              {authError}
            </p>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="w-full py-gutter-md rounded-full bg-primary-red text-light-on-primary font-label text-label-lg shadow-sm mt-gutter-xs disabled:opacity-60"
          >
            {submitting ? "Signing In..." : "Sign In as Store Manager"}
          </button>
        </form>
        <div className="pt-gutter-md border-t border-light-outline-variant text-center">
          <Link
            to="/admin/login"
            className="inline-flex items-center py-1 font-label text-label-sm text-light-primary hover:underline"
          >
            Store Owner? Sign in to Owner Admin →
          </Link>
        </div>
      </main>
    </div>
  );
}
