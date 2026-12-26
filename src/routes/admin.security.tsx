import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { AdminShell } from "@/components/layout/AdminShell";
import { OpsDialog, OpsButton, OpsField, OpsError } from "@/components/admin/OpsControls";
import { shouldUseBackendApi } from "@/services/api";
import { authService } from "@/services/auth-service";
import { securityService, type BackendStaffMember } from "@/services/admin-security-service";
import { privateHead } from "@/lib/seo";

export const Route = createFileRoute("/admin/security")({
  head: () =>
    privateHead(
      "Admin — Security & Team Management | House of Munch",
      "House of Munch owner admin security workspace.",
    ),
  component: OpsSecurityPage,
});

function OpsSecurityPage() {
  const apiMode = shouldUseBackendApi();
  const navigate = useNavigate();
  const authState = authService.useAuthState();
  const session =
    authState.session?.role === "admin" ? authState.session : authService.getSession("admin");
  const [initial] = useState(() => securityService.get());
  const [members, setMembers] = useState(initial.members);
  const [liveStaff, setLiveStaff] = useState<BackendStaffMember[]>([]);
  const [loading, setLoading] = useState(() => apiMode);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editor, setEditor] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState(initial.roles[0] ?? "");
  const [staffPassword, setStaffPassword] = useState("");
  const [error, setError] = useState("");
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);

  const loadStaff = useCallback(async () => {
    if (!apiMode) return;
    setLoading(true);
    setLoadError(null);
    try {
      const list = await securityService.listStaff();
      setLiveStaff(list);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load team accounts.");
    } finally {
      setLoading(false);
    }
  }, [apiMode]);

  useEffect(() => {
    void loadStaff();
  }, [loadStaff]);

  function openInvite() {
    setEditor("invite");
    setName("");
    setEmail("");
    setStaffPassword("");
    setRole(initial.roles[0] ?? "");
    setError("");
  }
  function openEdit(id: string) {
    const member = members.find((value) => value.id === id);
    if (!member) return;
    setEditor(id);
    setName(member.name);
    setEmail(member.email);
    setRole(member.role);
    setError("");
  }
  async function saveMember(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (apiMode && editor === "invite") {
      if (name.trim().length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        setError("Enter a valid full name and email address.");
        return;
      }
      if (
        staffPassword.length < 12 ||
        !/[a-z]/.test(staffPassword) ||
        !/[A-Z]/.test(staffPassword) ||
        !/\d/.test(staffPassword)
      ) {
        setError("Temporary password needs 12+ characters with uppercase, lowercase, and a digit.");
        return;
      }
      setBusy(true);
      setError("");
      try {
        const created = await securityService.provisionStaff({
          name: name.trim(),
          email: email.trim(),
          password: staffPassword,
          role: "MANAGER",
        });
        setLiveStaff((prev) => [...prev, created]);
        setEditor(null);
        toast.success(`Manager account provisioned for ${created.email}.`);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not provision staff account.");
      } finally {
        setBusy(false);
      }
      return;
    }

    if (
      name.trim().length < 2 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
      !initial.roles.includes(role)
    ) {
      setError("Enter a full name, valid email, and authorized role.");
      return;
    }
    if (
      members.some(
        (member) =>
          member.id !== editor && member.email.toLowerCase() === email.trim().toLowerCase(),
      ) ||
      email.trim().toLowerCase() === "arjun@houseofmunch.in"
    ) {
      setError("This email already belongs to a team account.");
      return;
    }
    const member = {
      id: editor === "invite" ? crypto.randomUUID() : (editor ?? ""),
      name: name.trim(),
      email: email.trim(),
      role,
      status: "Active",
    };
    setMembers((values) =>
      editor === "invite"
        ? [...values, member]
        : values.map((value) => (value.id === editor ? member : value)),
    );
    setEditor(null);
    toast.info("Demo: team updated locally. No invitation was sent or real permissions changed.");
  }

  async function toggleStaffStatus(member: BackendStaffMember) {
    if (!apiMode || busy) return;
    const nextStatus = member.status === "DISABLED" ? "ACTIVE" : "DISABLED";
    setBusy(true);
    try {
      const updated = await securityService.updateStaffStatus(member.id, nextStatus);
      setLiveStaff((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
      toast.success(`${updated.name} status updated to ${updated.status}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update staff status.");
    } finally {
      setBusy(false);
    }
  }

  async function changePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (apiMode && !currentPassword) {
      setError("Enter your current password.");
      return;
    }
    if (
      password.length < 12 ||
      !/[a-z]/.test(password) ||
      !/[A-Z]/.test(password) ||
      !/\d/.test(password)
    ) {
      setError("Use at least 12 characters with uppercase, lowercase, and a number.");
      return;
    }
    if (password !== confirmation) {
      setError("Passwords must match.");
      return;
    }
    if (!apiMode) {
      setCurrentPassword("");
      setPassword("");
      setConfirmation("");
      setPasswordOpen(false);
      setError("");
      toast.info("Demo only — no password was stored or changed.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await authService.changeStaffPassword({
        currentPassword,
        newPassword: password,
        confirmPassword: confirmation,
      });
      setCurrentPassword("");
      setPassword("");
      setConfirmation("");
      setPasswordOpen(false);
      toast.success("Password updated and active sessions rotated. Please sign in again.");
      void navigate({ to: "/admin/login" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update password.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <AdminShell active="security">
      <header className="bg-light-surface-lowest border-b border-light-outline-variant px-gutter-lg py-gutter-md flex items-center justify-between">
        <h1 className="font-headline text-headline-md text-light-on-surface">
          Security &amp; Team Management
        </h1>
        <button
          type="button"
          className="px-gutter-lg py-gutter-sm rounded-full bg-primary-red text-light-on-primary font-label text-label-sm"
          onClick={openInvite}
        >
          + Add Manager Account
        </button>
      </header>
      <main className="p-gutter-lg flex flex-col gap-gutter-lg max-w-5xl">
        {/* Owner Account */}
        <section className="rounded-xl bg-light-surface-lowest p-gutter-lg border-2 border-primary-yellow flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div>
            <span className="px-gutter-md py-gutter-xs rounded-full bg-primary-yellow text-light-on-secondary font-label text-label-sm">
              Owner Account • Full Access
            </span>
            <h2 className="font-title text-title-lg mt-gutter-xs">
              {apiMode ? (session?.name ?? "Owner Account") : "Arjun Mehta"}
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              {apiMode
                ? `${session?.email ?? "Admin session"} • JWT HttpOnly Session`
                : "arjun@houseofmunch.in • 2FA Enabled"}
            </p>
          </div>
          <button
            type="button"
            className="min-h-11 px-gutter-lg py-gutter-sm rounded-full bg-light-surface-container font-label text-label-sm w-fit"
            onClick={() => {
              setPasswordOpen(true);
              setError("");
            }}
          >
            Update Password
          </button>
        </section>
        {/* Separate Manager Accounts */}
        <section className="rounded-xl bg-light-surface-lowest border border-light-outline-variant overflow-x-auto">
          <div className="p-gutter-lg border-b border-light-outline-variant">
            <h2 className="font-headline text-headline-md">Authorized Manager Accounts</h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Role-based permissions restrict managers from billing, store settings, and owner
              security.
            </p>
          </div>
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container">
              <tr>
                <th className="px-gutter-lg py-gutter-sm font-label text-label-sm text-light-on-surface-variant">
                  Manager
                </th>
                <th className="px-gutter-lg py-gutter-sm font-label text-label-sm text-light-on-surface-variant">
                  Role Permissions
                </th>
                <th className="px-gutter-lg py-gutter-sm font-label text-label-sm text-light-on-surface-variant">
                  Status
                </th>
                <th className="px-gutter-lg py-gutter-sm font-label text-label-sm text-light-on-surface-variant">
                  Security
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {apiMode ? (
                loading ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-gutter-lg py-gutter-md text-light-on-surface-variant"
                    >
                      Loading staff accounts...
                    </td>
                  </tr>
                ) : loadError ? (
                  <tr>
                    <td colSpan={4} className="px-gutter-lg py-gutter-md text-error">
                      {loadError}
                    </td>
                  </tr>
                ) : (
                  liveStaff
                    .filter((m) => m.role === "MANAGER" && m.id !== session?.id)
                    .map((member) => (
                      <tr key={member.id}>
                        <td className="px-gutter-lg py-gutter-md">
                          <p className="font-title text-title-md">{member.name}</p>
                          <p className="font-body text-body-sm text-light-on-surface-variant">
                            {member.email}
                          </p>
                        </td>
                        <td className="px-gutter-lg py-gutter-md font-body text-body-sm">
                          {member.role} • {member.permissions.join(", ") || "Standard Permissions"}
                        </td>
                        <td className="px-gutter-lg py-gutter-md">
                          <span
                            className={`px-gutter-md py-gutter-xs rounded-full font-label text-label-sm ${
                              member.status === "ACTIVE"
                                ? "bg-success text-on-success"
                                : "bg-error text-on-error"
                            }`}
                          >
                            {member.status}
                          </span>
                        </td>
                        <td className="px-gutter-lg py-gutter-md">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void toggleStaffStatus(member)}
                            className="min-h-11 inline-flex items-center px-2 font-label text-label-sm text-light-primary hover:underline disabled:opacity-60"
                          >
                            {member.status === "DISABLED" ? "Enable" : "Disable"}
                          </button>
                        </td>
                      </tr>
                    ))
                )
              ) : (
                members.map((member) => (
                  <tr key={member.id}>
                    <td className="px-gutter-lg py-gutter-md">
                      <p className="font-title text-title-md">{member.name}</p>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {member.email}
                      </p>
                    </td>
                    <td className="px-gutter-lg py-gutter-md font-body text-body-sm">
                      <button
                        type="button"
                        className="min-h-7 py-1 inline-flex items-center text-left hover:underline"
                        onClick={() => openEdit(member.id)}
                        aria-label={`Edit role for ${member.name}`}
                      >
                        {member.role}
                      </button>
                    </td>
                    <td className="px-gutter-lg py-gutter-md">
                      <span className="px-gutter-md py-gutter-xs rounded-full bg-success text-on-success font-label text-label-sm">
                        Active
                      </span>
                    </td>
                    <td className="px-gutter-lg py-gutter-md">
                      <button
                        type="button"
                        className="min-h-7 inline-flex items-center font-label text-label-sm text-light-primary hover:underline"
                        onClick={() =>
                          toast.info(
                            `Demo only — no password reset email was sent to ${member.email}.`,
                          )
                        }
                      >
                        Reset Password
                      </button>
                      <button
                        type="button"
                        onClick={() => setRemoving(member.id)}
                        className="min-h-7 flex items-center font-label text-label-sm text-error hover:underline"
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </section>
      </main>

      {editor && (
        <OpsDialog
          title={editor === "invite" ? "Add Manager Account" : "Edit Manager Account"}
          onClose={() => setEditor(null)}
        >
          <form
            noValidate
            onSubmit={(e) => void saveMember(e)}
            className="flex flex-col gap-gutter-md"
          >
            <OpsField label="Full Name" value={name} onChange={setName} required />
            <OpsField label="Email" type="email" value={email} onChange={setEmail} required />
            {apiMode && editor === "invite" ? (
              <OpsField
                label="Initial Password (12+ chars, upper, lower, digit)"
                type="password"
                value={staffPassword}
                onChange={setStaffPassword}
                required
              />
            ) : (
              <label className="flex flex-col gap-gutter-xs">
                Role Permissions
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="rounded-md border border-light-outline-variant"
                >
                  {initial.roles.map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </label>
            )}
            <OpsError message={error} />
            <OpsButton type="submit" disabled={busy}>
              {apiMode && editor === "invite"
                ? busy
                  ? "Provisioning..."
                  : "Provision Manager"
                : editor === "invite"
                  ? "Add Demo Member"
                  : "Save Role Changes"}
            </OpsButton>
          </form>
        </OpsDialog>
      )}
      {removing && (
        <OpsDialog title="Remove Manager Account?" onClose={() => setRemoving(null)}>
          <p>
            Remove {members.find((member) => member.id === removing)?.name} from the demo team? This
            only affects this session.
          </p>
          <div className="flex flex-wrap gap-gutter-sm">
            <OpsButton
              onClick={() => {
                setMembers((values) => values.filter((member) => member.id !== removing));
                setRemoving(null);
                toast.info("Demo: member removed locally. No real access was revoked.");
              }}
            >
              Confirm Remove
            </OpsButton>
            <OpsButton onClick={() => setRemoving(null)}>Cancel</OpsButton>
          </div>
        </OpsDialog>
      )}
      {passwordOpen && (
        <OpsDialog
          title="Update Password"
          onClose={() => {
            setPasswordOpen(false);
            setCurrentPassword("");
            setPassword("");
            setConfirmation("");
          }}
        >
          <form
            noValidate
            onSubmit={(event) => void changePassword(event)}
            className="flex flex-col gap-gutter-md"
          >
            {apiMode ? (
              <OpsField
                label="Current Password"
                type="password"
                value={currentPassword}
                onChange={setCurrentPassword}
                required
              />
            ) : null}
            <OpsField
              label="New Password"
              type="password"
              value={password}
              onChange={setPassword}
              required
            />
            <OpsField
              label="Confirm Password"
              type="password"
              value={confirmation}
              onChange={setConfirmation}
              required
            />
            <OpsError message={error} />
            <OpsButton type="submit" disabled={busy}>
              {apiMode ? (busy ? "Updating..." : "Update Password") : "Update Demo Password"}
            </OpsButton>
          </form>
        </OpsDialog>
      )}
    </AdminShell>
  );
}
