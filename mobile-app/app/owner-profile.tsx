import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { ErrorState, LoadingState } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { accountApi } from "@/services/account-api";
import { ApiError } from "@/services/api-client";
import { colors, radii, spacing, typography } from "@/theme";
import { validateProfileName } from "@/utils/account-validation";

export default function OwnerProfileScreen() {
  const { status: authStatus, session, updateSession } = useAuth();

  const [draftName, setDraftName] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    kind: "success" | "error";
    message: string;
  } | null>(null);

  const profileQuery = useQuery({
    queryKey: ["owner-profile"],
    queryFn: () => accountApi.getProfile(),
    enabled: authStatus === "authenticated",
    staleTime: 30_000,
  });

  useEffect(() => {
    if (profileQuery.data) {
      updateSession(profileQuery.data);
    }
  }, [profileQuery.data, updateSession]);

  const nameInput = draftName ?? profileQuery.data?.name ?? session?.name ?? "";

  const updateMutation = useMutation({
    mutationFn: (name: string) => accountApi.updateProfileName(name),
    onSuccess: (updated) => {
      updateSession(updated);
      setDraftName(null);
      setFeedback({
        kind: "success",
        message: "Owner profile updated successfully.",
      });
    },
    onError: (err) => {
      const message =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Unable to update profile.";
      setFeedback({ kind: "error", message });
    },
  });

  function handleSave() {
    if (updateMutation.isPending) return;
    const validationError = validateProfileName(nameInput);
    if (validationError) {
      setFeedback({ kind: "error", message: validationError });
      return;
    }
    setFeedback(null);
    updateMutation.mutate(nameInput.trim());
  }

  if (profileQuery.isLoading && !profileQuery.data && !session) {
    return <LoadingState message="Loading owner profile..." />;
  }

  if (profileQuery.error && !profileQuery.data && !session) {
    return (
      <ErrorState
        message={profileQuery.error.message || "Could not load owner profile."}
        onRetry={() => {
          void profileQuery.refetch();
        }}
      />
    );
  }

  const profile = profileQuery.data ?? session;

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
          <View style={styles.headerRow}>
            <View style={styles.avatar}>
              <Ionicons name="person" size={24} color={colors.textOnYellow} />
            </View>
            <View style={styles.headerCopy}>
              <Text style={styles.ownerName}>{profile?.name ?? "Owner Admin"}</Text>
              <Text style={styles.ownerRole}>{profile?.roleLabel ?? "Owner Account"}</Text>
            </View>
          </View>

          <View style={styles.readOnlyRow}>
            <Text style={styles.metaLabel}>Email Address</Text>
            <Text style={styles.metaValue}>{profile?.email ?? "—"}</Text>
          </View>

          <View style={styles.readOnlyRow}>
            <Text style={styles.metaLabel}>Role</Text>
            <Text style={styles.metaValue}>{profile?.roleLabel ?? "Owner Admin"}</Text>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Edit Profile</Text>
          <Text style={styles.helperText}>
            Update the display name associated with your Owner Admin account.
          </Text>

          <Text style={styles.label}>Full Name</Text>
          <TextInput
            style={styles.input}
            value={nameInput}
            onChangeText={(text) => {
              setDraftName(text);
              if (feedback?.kind === "error") setFeedback(null);
            }}
            placeholder="Enter your full name"
            placeholderTextColor={colors.textMuted}
            maxLength={120}
            editable={!updateMutation.isPending}
          />

          {feedback ? (
            <Text
              style={[
                styles.feedbackText,
                feedback.kind === "success" ? styles.successText : styles.errorText,
              ]}
            >
              {feedback.message}
            </Text>
          ) : null}

          <Pressable
            style={[styles.saveBtn, updateMutation.isPending && styles.disabled]}
            disabled={updateMutation.isPending}
            onPress={handleSave}
          >
            {updateMutation.isPending ? (
              <ActivityIndicator size="small" color={colors.textOnBrand} />
            ) : (
              <Text style={styles.saveBtnText}>Save Profile</Text>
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
    gap: spacing.md,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.brandYellowSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  headerCopy: {
    flex: 1,
    gap: 2,
  },
  ownerName: {
    ...typography.titleMd,
    color: colors.textPrimary,
  },
  ownerRole: {
    ...typography.caption,
    color: colors.brandRed,
    fontWeight: "700",
  },
  readOnlyRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
  },
  metaLabel: {
    ...typography.bodySm,
    color: colors.textSecondary,
  },
  metaValue: {
    ...typography.bodySm,
    fontWeight: "600",
    color: colors.textPrimary,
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
  input: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    ...typography.body,
    color: colors.textPrimary,
  },
  feedbackText: {
    ...typography.bodySm,
    fontWeight: "600",
  },
  successText: {
    color: colors.success,
  },
  errorText: {
    color: colors.error,
  },
  saveBtn: {
    backgroundColor: colors.brandRed,
    borderRadius: radii.pill,
    paddingVertical: spacing.md,
    alignItems: "center",
    justifyContent: "center",
  },
  saveBtnText: {
    ...typography.label,
    color: colors.textOnBrand,
  },
  disabled: {
    opacity: 0.6,
  },
});
