import { Ionicons } from "@expo/vector-icons";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useAuth } from "@/context/AuthContext";
import { accountApi } from "@/services/account-api";
import { ApiError } from "@/services/api-client";
import { colors, radii, spacing, typography } from "@/theme";
import { validatePasswordChange } from "@/utils/account-validation";

export default function ChangePasswordScreen() {
  const { clearSessionAfterPasswordChange } = useAuth();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const changeMutation = useMutation({
    mutationFn: () =>
      accountApi.changePassword({
        currentPassword,
        newPassword,
        confirmPassword,
      }),
    onSuccess: (res) => {
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setErrorMessage(null);
      Alert.alert(
        "Password Changed",
        res.message ||
          "Your password has been updated and active sessions revoked. Please sign in with your new password.",
        [
          {
            text: "Sign In Again",
            onPress: () => {
              void clearSessionAfterPasswordChange();
            },
          },
        ],
        { cancelable: false },
      );
    },
    onError: (err) => {
      const msg =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Unable to change password.";
      setErrorMessage(msg);
    },
  });

  function handleSubmit() {
    if (changeMutation.isPending) return;
    const validationError = validatePasswordChange({
      currentPassword,
      newPassword,
      confirmPassword,
    });
    if (validationError) {
      setErrorMessage(validationError);
      return;
    }
    setErrorMessage(null);
    changeMutation.mutate();
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Change Owner Password</Text>
          <Text style={styles.helperText}>
            Use at least 12 characters with uppercase, lowercase, and numeric characters. Changing
            your password revokes active sessions and requires signing in again.
          </Text>

          <Text style={styles.label}>Current Password</Text>
          <View style={styles.passwordRow}>
            <TextInput
              style={styles.passwordInput}
              value={currentPassword}
              onChangeText={(text) => {
                setCurrentPassword(text);
                if (errorMessage) setErrorMessage(null);
              }}
              secureTextEntry={!showCurrent}
              placeholder="Enter current password"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              editable={!changeMutation.isPending}
            />
            <Pressable
              style={styles.eyeBtn}
              onPress={() => setShowCurrent((v) => !v)}
              hitSlop={8}
            >
              <Ionicons
                name={showCurrent ? "eye-off-outline" : "eye-outline"}
                size={20}
                color={colors.textSecondary}
              />
            </Pressable>
          </View>

          <Text style={styles.label}>New Password</Text>
          <View style={styles.passwordRow}>
            <TextInput
              style={styles.passwordInput}
              value={newPassword}
              onChangeText={(text) => {
                setNewPassword(text);
                if (errorMessage) setErrorMessage(null);
              }}
              secureTextEntry={!showNew}
              placeholder="At least 12 chars (A-Z, a-z, 0-9)"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              editable={!changeMutation.isPending}
            />
            <Pressable
              style={styles.eyeBtn}
              onPress={() => setShowNew((v) => !v)}
              hitSlop={8}
            >
              <Ionicons
                name={showNew ? "eye-off-outline" : "eye-outline"}
                size={20}
                color={colors.textSecondary}
              />
            </Pressable>
          </View>

          <Text style={styles.label}>Confirm New Password</Text>
          <View style={styles.passwordRow}>
            <TextInput
              style={styles.passwordInput}
              value={confirmPassword}
              onChangeText={(text) => {
                setConfirmPassword(text);
                if (errorMessage) setErrorMessage(null);
              }}
              secureTextEntry={!showConfirm}
              placeholder="Re-enter new password"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              editable={!changeMutation.isPending}
            />
            <Pressable
              style={styles.eyeBtn}
              onPress={() => setShowConfirm((v) => !v)}
              hitSlop={8}
            >
              <Ionicons
                name={showConfirm ? "eye-off-outline" : "eye-outline"}
                size={20}
                color={colors.textSecondary}
              />
            </Pressable>
          </View>

          {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}

          <Pressable
            style={[styles.submitBtn, changeMutation.isPending && styles.disabled]}
            disabled={changeMutation.isPending}
            onPress={handleSubmit}
          >
            {changeMutation.isPending ? (
              <ActivityIndicator size="small" color={colors.textOnBrand} />
            ) : (
              <Text style={styles.submitBtnText}>Update Password</Text>
            )}
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  sectionTitle: {
    ...typography.titleSm,
    color: colors.textPrimary,
  },
  helperText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  label: {
    ...typography.label,
    color: colors.textPrimary,
  },
  passwordRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
  },
  passwordInput: {
    flex: 1,
    paddingVertical: spacing.sm,
    ...typography.body,
    color: colors.textPrimary,
  },
  eyeBtn: {
    paddingLeft: spacing.sm,
  },
  errorText: {
    ...typography.bodySm,
    color: colors.error,
    fontWeight: "600",
  },
  submitBtn: {
    backgroundColor: colors.brandRed,
    borderRadius: radii.pill,
    paddingVertical: spacing.md,
    alignItems: "center",
    justifyContent: "center",
    marginTop: spacing.xs,
  },
  submitBtnText: {
    ...typography.label,
    color: colors.textOnBrand,
  },
  disabled: {
    opacity: 0.6,
  },
});
