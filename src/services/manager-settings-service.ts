import { managerProfile, type ManagerProfile } from "@/mocks/manager-settings";
import { shouldUseBackendApi } from "@/services/api";
import { authService } from "@/services/auth-service";

let profile: ManagerProfile = { ...managerProfile };
export const managerSettingsService = {
  getProfile: (): ManagerProfile => {
    if (shouldUseBackendApi()) {
      const session = authService.getSession("manager");
      return {
        name: session?.name ?? "",
        role: session?.roleLabel ?? "Manager",
        email: session?.email ?? "",
      };
    }
    return { ...profile };
  },
  async saveProfile(name: string): Promise<ManagerProfile> {
    const clean = name.trim();
    if (clean.length < 2 || clean.length > 80)
      throw new Error("Name must be between 2 and 80 characters.");
    if (shouldUseBackendApi()) {
      const updated = await authService.updateProfile({ name: clean });
      return {
        name: updated.name,
        role: updated.roleLabel ?? "Manager",
        email: updated.email ?? "",
      };
    }
    profile = { ...profile, name: clean };
    return { ...profile };
  },
  validatePassword(current: string, next: string): string {
    if (!current) return "Enter your current password.";
    if (next.length < 8) return "New password must contain at least 8 characters.";
    if (next === current) return "Choose a different new password.";
    return "";
  },
};
