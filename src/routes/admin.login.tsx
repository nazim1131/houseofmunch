import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { OpsError } from "@/components/admin/OpsControls";
import { Icon } from "@/components/common/Icon";
import { BrandLogo } from "@/components/common/BrandLogo";
import { authService } from "@/services/auth-service";
import { sanitizeInternalRedirect } from "@/lib/route-guards";
import { privateHead } from "@/lib/seo";

export const Route = createFileRoute("/admin/login")({
  validateSearch: (search: Record<string, unknown>): { redirect?: string } =>
    typeof search["redirect"] === "string" && search["redirect"]
      ? { redirect: search["redirect"] }
      : {},
  head: () =>
    privateHead("Admin Login — House of Munch", "House of Munch owner admin sign-in portal."),
  component: OpsLoginPage,
});

function OpsLoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();

  async function signIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || password.length < 8) {
      setError("Enter a valid admin email and a password of at least 8 characters.");
      return;
    }
    setError("");
    setSubmitting(true);
    try {
      await authService.loginAdmin(email.trim(), password);
      toast.success("Signed in to Admin Portal.");
      const rawRedirect =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search).get("redirect")
          : undefined;
      const target = sanitizeInternalRedirect(rawRedirect, "admin") ?? "/admin/dashboard";
      void navigate({ to: target as never });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to sign in. Please verify your credentials and try again.";
      setError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="bg-light-surface text-light-on-surface font-body antialiased min-h-screen flex items-center justify-center p-gutter-lg">
      <main className="w-full max-w-md rounded-2xl bg-light-surface-lowest p-gutter-xl shadow-xl border border-light-outline-variant flex flex-col gap-gutter-lg">
        <div className="flex flex-col items-center text-center gap-gutter-sm">
          <BrandLogo variant="auth" surface="light" />
          <div>
            <span className="px-gutter-md py-gutter-xs rounded-full bg-primary-yellow text-light-on-secondary font-label text-label-sm">
              Owner &amp; Authorized Admin
            </span>
            <h1 className="font-headline text-headline-md text-light-on-surface mt-gutter-sm">
              House of Munch Admin
            </h1>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Sign in to manage kitchen orders, menu, and store operations.
            </p>
          </div>
        </div>
        <form noValidate onSubmit={(e) => void signIn(e)} className="flex flex-col gap-gutter-md">
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-light-on-surface">Admin Email</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="username"
              placeholder="admin@houseofmunch.in"
              aria-invalid={Boolean(error)}
              className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-light-on-surface">Password</span>
            <div className="relative flex items-center">
              <input
                type={showPassword ? "text" : "password"}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                placeholder="••••••••"
                aria-invalid={Boolean(error)}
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
          </label>
          <OpsError message={error} />
          <button
            type="submit"
            disabled={submitting}
            className="w-full py-gutter-md rounded-full bg-primary-red text-light-on-primary font-label text-label-lg shadow-sm hover:opacity-90 mt-gutter-xs disabled:opacity-60"
          >
            {submitting ? "Signing In..." : "Sign In to Admin Panel"}
          </button>
        </form>
        <div className="pt-gutter-md border-t border-light-outline-variant text-center">
          <Link
            to="/manager/login"
            className="inline-flex items-center py-1 font-label text-label-sm text-light-primary hover:underline"
          >
            Staff Manager? Sign in via Manager Portal →
          </Link>
        </div>
      </main>
    </div>
  );
}
