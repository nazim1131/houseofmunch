import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ManagerShell } from "@/components/layout/ManagerShell";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Icon } from "@/components/common/Icon";
import { shouldUseBackendApi } from "@/services/api";
import { authService } from "@/services/auth-service";
import { managerSettingsService } from "@/services/manager-settings-service";
import { privateHead } from "@/lib/seo";
export const Route = createFileRoute("/manager/settings")({
  head: () =>
    privateHead(
      "Manager — Account Settings | House of Munch",
      "Manager account settings workspace.",
    ),
  component: ManagerPage,
});
function ManagerPage() {
  const apiMode = shouldUseBackendApi();
  const navigate = useNavigate();
  const authState = authService.useAuthState();
  const session =
    authState.session?.role === "manager" ? authState.session : authService.getSession("manager");
  const [profile, setProfile] = useState(() => managerSettingsService.getProfile());
  const [nameDirty, setNameDirty] = useState(false);

  useEffect(() => {
    if (!apiMode || !session) return;
    setProfile((prev) => ({
      name: nameDirty ? prev.name : session.name,
      role: session.roleLabel ?? prev.role ?? "Manager",
      email: session.email ?? prev.email ?? "",
    }));
  }, [apiMode, session?.id, session?.name, session?.email, session?.roleLabel, nameDirty, session]);
  const [saving, setSaving] = useState(false);
  const [nameError, setNameError] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const updated = await managerSettingsService.saveProfile(profile.name);
      setProfile(updated);
      setNameError("");
      toast.success(
        apiMode ? "Staff profile saved." : "Demo: staff profile saved for this session.",
      );
    } catch (error: unknown) {
      setNameError(error instanceof Error ? error.message : "Unable to save profile.");
    } finally {
      setSaving(false);
    }
  }
  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (changingPassword) return;
    if (!apiMode) {
      const error = managerSettingsService.validatePassword(currentPassword, newPassword);
      setPasswordError(error);
      if (error) return;
      setCurrentPassword("");
      setNewPassword("");
      toast("Demo only — no password was changed or stored.");
      return;
    }
    if (!currentPassword) {
      setPasswordError("Enter your current password.");
      return;
    }
    if (
      newPassword.length < 12 ||
      !/[a-z]/.test(newPassword) ||
      !/[A-Z]/.test(newPassword) ||
      !/\d/.test(newPassword)
    ) {
      setPasswordError("Use at least 12 characters with uppercase, lowercase, and a digit.");
      return;
    }
    if (newPassword === currentPassword) {
      setPasswordError("Choose a different new password.");
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordError("New password and confirmation do not match.");
      return;
    }
    setChangingPassword(true);
    setPasswordError("");
    try {
      await authService.changeStaffPassword({
        currentPassword,
        newPassword,
        confirmPassword: confirmNewPassword,
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
      toast.success("Password updated and sessions rotated. Please sign in again.");
      void navigate({ to: "/manager/login" });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not update password.";
      setPasswordError(message);
      toast.error(message);
    } finally {
      setChangingPassword(false);
    }
  }
  return (
    <ManagerShell active="settings">
      <header className="bg-light-surface-lowest border-b border-light-outline-variant px-gutter-lg py-gutter-md flex items-center justify-between">
        <h1 className="font-headline text-headline-md">Manager Account Settings</h1>
        <span className="px-gutter-md py-gutter-xs rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm">
          Authorized Staff
        </span>
      </header>
      <main className="p-gutter-lg max-w-3xl flex flex-col gap-gutter-lg">
        <form
          noValidate
          onSubmit={(e) => void saveProfile(e)}
          className="rounded-xl bg-light-surface-lowest p-gutter-xl border border-light-outline-variant grid grid-cols-1 sm:grid-cols-2 gap-gutter-md"
        >
          <h2 className="font-headline text-headline-md sm:col-span-2">Staff Profile</h2>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm">Name</span>
            <input
              type="text"
              value={profile.name}
              onChange={(event) => {
                setNameDirty(true);
                setProfile((previous) => ({
                  ...previous,
                  name: event.target.value,
                }));
              }}
              autoComplete="name"
              aria-invalid={Boolean(nameError)}
              aria-describedby={nameError ? "name-error" : undefined}
              className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm"
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm">Role (Assigned by Owner)</span>
            <input
              type="text"
              value={profile.role}
              disabled
              className="rounded-md border border-light-outline-variant bg-light-surface px-gutter-md py-gutter-sm text-light-on-surface-variant"
            />
          </label>
          <label className="flex flex-col gap-gutter-xs sm:col-span-2">
            <span className="font-label text-label-sm">Staff Email</span>
            <input
              type="email"
              value={profile.email}
              disabled
              className="rounded-md border border-light-outline-variant bg-light-surface px-gutter-md py-gutter-sm text-light-on-surface-variant"
            />
          </label>
          {nameError && (
            <p id="name-error" role="alert" className="text-error text-body-sm sm:col-span-2">
              {nameError}
            </p>
          )}
          <button
            type="submit"
            disabled={saving}
            className="min-h-11 px-gutter-xl py-gutter-sm rounded-full bg-primary-red text-light-on-primary font-label text-label-lg w-fit sm:col-span-2 disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save Profile"}
          </button>
        </form>
        <form
          noValidate
          onSubmit={(event) => void changePassword(event)}
          className="rounded-xl bg-light-surface-lowest p-gutter-xl border border-light-outline-variant flex flex-col gap-gutter-md"
        >
          <h2 className="font-headline text-headline-md">Change Password</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm">Current Password</span>
              <div className="relative flex items-center">
                <input
                  type={showCurrentPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  aria-invalid={Boolean(passwordError)}
                  aria-describedby="password-note password-error"
                  placeholder="••••••••"
                  className="w-full rounded-md border border-light-outline-variant pl-gutter-md pr-11 py-gutter-sm"
                />
                <button
                  type="button"
                  aria-label={
                    showCurrentPassword ? "Hide current password" : "Show current password"
                  }
                  aria-pressed={showCurrentPassword}
                  onClick={() => setShowCurrentPassword((prev) => !prev)}
                  className="absolute right-1 min-w-11 min-h-11 inline-flex items-center justify-center rounded-md text-light-on-surface-variant hover:text-light-on-surface"
                >
                  <Icon
                    name={showCurrentPassword ? "visibility_off" : "visibility"}
                    className="text-title-lg"
                  />
                </button>
              </div>
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm">New Password</span>
              <div className="relative flex items-center">
                <input
                  type={showNewPassword ? "text" : "password"}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  aria-invalid={Boolean(passwordError)}
                  aria-describedby="password-note password-error"
                  placeholder="••••••••"
                  className="w-full rounded-md border border-light-outline-variant pl-gutter-md pr-11 py-gutter-sm"
                />
                <button
                  type="button"
                  aria-label={showNewPassword ? "Hide new password" : "Show new password"}
                  aria-pressed={showNewPassword}
                  onClick={() => setShowNewPassword((prev) => !prev)}
                  className="absolute right-1 min-w-11 min-h-11 inline-flex items-center justify-center rounded-md text-light-on-surface-variant hover:text-light-on-surface"
                >
                  <Icon
                    name={showNewPassword ? "visibility_off" : "visibility"}
                    className="text-title-lg"
                  />
                </button>
              </div>
            </label>
            {apiMode ? (
              <label className="flex flex-col gap-gutter-xs sm:col-span-2">
                <span className="font-label text-label-sm">Confirm New Password</span>
                <div className="relative flex items-center">
                  <input
                    type={showConfirmPassword ? "text" : "password"}
                    autoComplete="new-password"
                    value={confirmNewPassword}
                    onChange={(event) => setConfirmNewPassword(event.target.value)}
                    aria-invalid={Boolean(passwordError)}
                    aria-describedby="password-note password-error"
                    placeholder="••••••••"
                    className="w-full rounded-md border border-light-outline-variant pl-gutter-md pr-11 py-gutter-sm"
                  />
                  <button
                    type="button"
                    aria-label={
                      showConfirmPassword ? "Hide confirm password" : "Show confirm password"
                    }
                    aria-pressed={showConfirmPassword}
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    className="absolute right-1 min-w-11 min-h-11 inline-flex items-center justify-center rounded-md text-light-on-surface-variant hover:text-light-on-surface"
                  >
                    <Icon
                      name={showConfirmPassword ? "visibility_off" : "visibility"}
                      className="text-title-lg"
                    />
                  </button>
                </div>
              </label>
            ) : null}
          </div>
          <p id="password-note" className="font-body text-body-sm text-light-on-surface-variant">
            {apiMode
              ? "Password updates require 12+ characters (uppercase, lowercase, and a digit) and revoke existing sessions across devices."
              : "Demo only — passwords are not verified, changed, or stored."}
          </p>
          <p id="password-error" role="alert" className="text-error text-body-sm">
            {passwordError}
          </p>
          <button
            type="submit"
            disabled={changingPassword}
            className="min-h-11 px-gutter-xl py-gutter-sm rounded-full bg-primary-red text-light-on-primary font-label text-label-lg w-fit disabled:opacity-60"
          >
            {changingPassword ? "Updating..." : "Update Staff Password"}
          </button>
        </form>
      </main>
    </ManagerShell>
  );
}
