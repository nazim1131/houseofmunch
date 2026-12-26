export function validateProfileName(rawName: string): string | null {
  const trimmed = rawName.trim();
  if (!trimmed) {
    return "Full name must not be empty.";
  }
  if (trimmed.length > 120) {
    return "Full name must be 120 characters or fewer.";
  }
  return null;
}

export function validatePasswordChange(input: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): string | null {
  if (!input.currentPassword) {
    return "Current password is required.";
  }
  if (input.newPassword.length < 12) {
    return "New password must be at least 12 characters long.";
  }
  if (input.newPassword.length > 128) {
    return "New password must be 128 characters or fewer.";
  }
  if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/.test(input.newPassword)) {
    return "New password must include uppercase, lowercase, and numeric characters.";
  }
  if (input.newPassword === input.currentPassword) {
    return "New password must differ from current password.";
  }
  if (input.newPassword !== input.confirmPassword) {
    return "New password and confirmation do not match.";
  }
  return null;
}
