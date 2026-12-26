import { Ionicons } from "@expo/vector-icons";
import * as Notifications from "expo-notifications";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenHeader } from "@/components/ui";
import { env } from "@/config/env";
import { useAuth } from "@/context/AuthContext";
import { useStoreSettings } from "@/hooks/useStoreSettings";
import { ApiError } from "@/services/api-client";
import { notificationsApi } from "@/services/notifications-api";
import { NEW_ORDERS_CHANNEL_ID } from "@/services/push-service";
import { colors, radii, spacing, typography } from "@/theme";
import type { StoreOverrideMode } from "@/types/api";

type PermissionState = "granted" | "denied" | "undetermined";

export default function SettingsScreen() {
  const router = useRouter();
  const { session, logout } = useAuth();
  const {
    settings,
    isLoading: isSettingsLoading,
    isUpdating: isStoreUpdating,
    errorMessage: storeError,
    updateSettings,
  } = useStoreSettings();

  const [loggingOut, setLoggingOut] = useState(false);
  const [storeFeedback, setStoreFeedback] = useState<string | null>(null);
  const [draftOpening, setDraftOpening] = useState<string | null>(null);
  const [draftClosing, setDraftClosing] = useState<string | null>(null);
  const [permissionState, setPermissionState] = useState<PermissionState>("undetermined");
  const [sendingTest, setSendingTest] = useState(false);
  const [testFeedback, setTestFeedback] = useState<{
    kind: "success" | "error";
    message: string;
  } | null>(null);

  const openingInput = draftOpening ?? settings?.openingTime ?? "06:00 AM";
  const closingInput = draftClosing ?? settings?.closingTime ?? "02:30 AM";

  const refreshPermissionState = useCallback(() => {
    void Notifications.getPermissionsAsync()
      .then((res) => {
        if (res.granted) {
          setPermissionState("granted");
        } else if (!res.canAskAgain) {
          setPermissionState("denied");
        } else {
          setPermissionState("undetermined");
        }
      })
      .catch(() => {
        setPermissionState("undetermined");
      });
  }, []);

  useEffect(() => {
    refreshPermissionState();
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active") {
        refreshPermissionState();
      }
    });
    return () => sub.remove();
  }, [refreshPermissionState]);

  async function handleSelectOverrideMode(mode: StoreOverrideMode) {
    if (isStoreUpdating) return;
    setStoreFeedback(null);
    try {
      const updated = await updateSettings({ overrideMode: mode });
      setStoreFeedback(
        `Mode set to ${updated.overrideMode ?? mode}. Kitchen is now ${updated.storeOpen ? "OPEN" : "CLOSED"}.`,
      );
    } catch (err) {
      const msg =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Unable to update store mode.";
      setStoreFeedback(msg);
    }
  }

  async function handleSaveSchedule() {
    if (isStoreUpdating) return;
    const open = openingInput.trim();
    const close = closingInput.trim();
    if (!open || !close) {
      setStoreFeedback("Enter both opening and closing times (e.g. 06:00 AM and 02:30 AM).");
      return;
    }
    setStoreFeedback(null);
    try {
      const updated = await updateSettings({ openingTime: open, closingTime: close });
      setDraftOpening(updated.openingTime);
      setDraftClosing(updated.closingTime);
      setStoreFeedback(
        `Schedule saved (${updated.openingTime} – ${updated.closingTime} ${updated.timezone}).`,
      );
    } catch (err) {
      const msg =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Unable to save store schedule.";
      setStoreFeedback(msg);
    }
  }

  async function handleSendTestAlert() {
    if (sendingTest) return;
    setSendingTest(true);
    setTestFeedback(null);
    try {
      const res = await notificationsApi.sendTestPush();
      if (res.sentCount > 0) {
        setTestFeedback({
          kind: "success",
          message: `Test alert sent to ${res.sentCount} active device(s).`,
        });
      } else {
        setTestFeedback({
          kind: "error",
          message: "No active Owner device token found. Ensure notifications are allowed.",
        });
      }
    } catch (err) {
      const msg =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Failed to send test alert.";
      setTestFeedback({ kind: "error", message: msg });
    } finally {
      setSendingTest(false);
    }
  }

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
    } finally {
      setLoggingOut(false);
    }
  }

  const effectiveOpen = settings?.storeOpen ?? false;
  const activeMode: StoreOverrideMode = settings?.overrideMode ?? "AUTO";

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.content}>
        <ScreenHeader
          title="Profile & Settings"
          subtitle="Owner Admin account, store operations, and alert diagnostics"
        />

        {/* Owner Profile Card */}
        <View style={styles.card}>
          <View style={styles.profileRow}>
            <View style={styles.avatar}>
              <Ionicons name="shield-checkmark" size={24} color={colors.textOnYellow} />
            </View>
            <View style={styles.profileCopy}>
              <Text style={styles.profileName}>{session?.name ?? "Owner Admin"}</Text>
              <Text style={styles.profileEmail}>{session?.email ?? "—"}</Text>
              <Text style={styles.profileRole}>{session?.roleLabel ?? "Owner Account"}</Text>
            </View>
          </View>
        </View>

        {/* Menu & Account Management */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Menu &amp; Account</Text>

          <Pressable
            style={styles.navRow}
            onPress={() => router.push("/reports")}
            accessibilityRole="button"
            accessibilityLabel="Business Reports"
          >
            <View style={styles.navIconWrap}>
              <Ionicons name="bar-chart-outline" size={20} color={colors.brandRed} />
            </View>
            <View style={styles.navCopy}>
              <Text style={styles.navTitle}>Business Reports</Text>
              <Text style={styles.navSubtitle}>Sales, revenue, product &amp; CSV/PDF exports</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </Pressable>

          <View style={styles.navDivider} />

          <Pressable
            style={styles.navRow}
            onPress={() => router.push("/customer-insights")}
            accessibilityRole="button"
            accessibilityLabel="Customer Insights"
          >
            <View style={styles.navIconWrap}>
              <Ionicons name="people-outline" size={20} color={colors.brandRed} />
            </View>
            <View style={styles.navCopy}>
              <Text style={styles.navTitle}>Customer Insights</Text>
              <Text style={styles.navSubtitle}>Repeat buyers, peak hours &amp; period growth</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </Pressable>

          <View style={styles.navDivider} />

          <Pressable
            style={styles.navRow}
            onPress={() => router.push("/products")}
            accessibilityRole="button"
            accessibilityLabel="Product Management"
          >
            <View style={styles.navIconWrap}>
              <Ionicons name="fast-food-outline" size={20} color={colors.brandRed} />
            </View>
            <View style={styles.navCopy}>
              <Text style={styles.navTitle}>Product Management</Text>
              <Text style={styles.navSubtitle}>Mark dishes available or sold out</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </Pressable>

          <View style={styles.navDivider} />

          <Pressable
            style={styles.navRow}
            onPress={() => router.push("/owner-profile")}
            accessibilityRole="button"
            accessibilityLabel="Owner Profile"
          >
            <View style={styles.navIconWrap}>
              <Ionicons name="person-outline" size={20} color={colors.brandRed} />
            </View>
            <View style={styles.navCopy}>
              <Text style={styles.navTitle}>Owner Profile</Text>
              <Text style={styles.navSubtitle}>View details and update display name</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </Pressable>

          <View style={styles.navDivider} />

          <Pressable
            style={styles.navRow}
            onPress={() => router.push("/change-password")}
            accessibilityRole="button"
            accessibilityLabel="Change Password"
          >
            <View style={styles.navIconWrap}>
              <Ionicons name="lock-closed-outline" size={20} color={colors.brandRed} />
            </View>
            <View style={styles.navCopy}>
              <Text style={styles.navTitle}>Change Password</Text>
              <Text style={styles.navSubtitle}>Update Owner Admin login password</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </Pressable>
        </View>

        {/* Store Operations Card */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Text style={styles.sectionTitle}>Store Operations</Text>
            {settings ? (
              <View
                style={[
                  styles.statusBadge,
                  effectiveOpen ? styles.badgeSuccess : styles.badgeError,
                ]}
              >
                <Text
                  style={[
                    styles.statusBadgeText,
                    { color: effectiveOpen ? colors.success : colors.error },
                  ]}
                >
                  {effectiveOpen ? "OPEN" : "CLOSED"}
                </Text>
              </View>
            ) : null}
          </View>

          {isSettingsLoading && !settings ? (
            <View style={styles.inlineLoading}>
              <ActivityIndicator size="small" color={colors.brandRed} />
              <Text style={styles.metaLabel}>Loading store settings...</Text>
            </View>
          ) : (
            <>
              <View style={styles.metaRow}>
                <Text style={styles.metaLabel}>Current Mode</Text>
                <Text style={styles.metaValue}>
                  {activeMode} · Source: {settings?.effectiveSource ?? "SCHEDULE"}
                </Text>
              </View>

              <View style={styles.metaRow}>
                <Text style={styles.metaLabel}>Timezone &amp; Next Boundary</Text>
                <Text style={styles.metaValue}>
                  {settings?.timezone ?? "Asia/Kolkata"} ·{" "}
                  {effectiveOpen
                    ? `Closes at ${settings?.nextClosingLabel ?? "—"}`
                    : `Reopens at ${settings?.nextOpeningLabel ?? "—"}`}
                </Text>
              </View>

              <View style={styles.modeRow}>
                {(
                  [
                    { key: "AUTO", label: "Auto" },
                    { key: "FORCE_OPEN", label: "Force Open" },
                    { key: "FORCE_CLOSED", label: "Force Closed" },
                  ] as const
                ).map((opt) => {
                  const selected = activeMode === opt.key;
                  return (
                    <Pressable
                      key={opt.key}
                      style={[
                        styles.modePill,
                        selected && styles.modePillActive,
                        isStoreUpdating && styles.disabled,
                      ]}
                      disabled={isStoreUpdating || !settings}
                      onPress={() => {
                        void handleSelectOverrideMode(opt.key);
                      }}
                    >
                      <Text
                        style={[
                          styles.modePillText,
                          selected && styles.modePillTextActive,
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.scheduleRow}>
                <View style={styles.scheduleCol}>
                  <Text style={styles.metaLabel}>Opening Time</Text>
                  <TextInput
                    style={styles.scheduleInput}
                    value={openingInput}
                    onChangeText={setDraftOpening}
                    placeholder="06:00 AM"
                    placeholderTextColor={colors.textMuted}
                    editable={!isStoreUpdating}
                  />
                </View>
                <View style={styles.scheduleCol}>
                  <Text style={styles.metaLabel}>Closing Time</Text>
                  <TextInput
                    style={styles.scheduleInput}
                    value={closingInput}
                    onChangeText={setDraftClosing}
                    placeholder="02:30 AM"
                    placeholderTextColor={colors.textMuted}
                    editable={!isStoreUpdating}
                  />
                </View>
              </View>

              <Pressable
                style={[styles.secondaryButton, isStoreUpdating && styles.disabled]}
                disabled={isStoreUpdating || !settings}
                onPress={() => {
                  void handleSaveSchedule();
                }}
              >
                {isStoreUpdating ? (
                  <ActivityIndicator size="small" color={colors.textOnYellow} />
                ) : (
                  <Text style={styles.secondaryButtonText}>Save Daily Schedule</Text>
                )}
              </Pressable>

              {storeError ? <Text style={styles.errorText}>{storeError}</Text> : null}
              {storeFeedback && !storeError ? (
                <Text style={styles.feedbackText}>{storeFeedback}</Text>
              ) : null}
            </>
          )}
        </View>

        {/* Notification Diagnostics Card */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Text style={styles.sectionTitle}>Notification Diagnostics</Text>
            <View
              style={[
                styles.statusBadge,
                permissionState === "granted" ? styles.badgeSuccess : styles.badgeError,
              ]}
            >
              <Text
                style={[
                  styles.statusBadgeText,
                  { color: permissionState === "granted" ? colors.success : colors.error },
                ]}
              >
                {permissionState === "granted"
                  ? "Allowed"
                  : permissionState === "denied"
                    ? "Denied"
                    : "Not Set"}
              </Text>
            </View>
          </View>

          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>Android Channel</Text>
            <Text style={styles.metaValue}>{NEW_ORDERS_CHANNEL_ID}</Text>
          </View>
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>Alert Sound</Text>
            <Text style={styles.metaValue}>notificationtone.mp3</Text>
          </View>

          {permissionState !== "granted" ? (
            <View style={styles.permissionWarningBox}>
              <Text style={styles.warningNote}>
                Enable Android notifications and set battery usage to Unrestricted so new order alerts arrive reliably.
              </Text>
              <Pressable
                style={styles.secondaryButton}
                onPress={() => {
                  void Linking.openSettings();
                }}
              >
                <Ionicons name="settings-outline" size={16} color={colors.textOnYellow} />
                <Text style={styles.secondaryButtonText}>Open Android Settings</Text>
              </Pressable>
            </View>
          ) : null}

          <Pressable
            style={[styles.primaryButton, sendingTest && styles.disabled]}
            disabled={sendingTest}
            onPress={() => {
              void handleSendTestAlert();
            }}
          >
            {sendingTest ? (
              <ActivityIndicator size="small" color={colors.textOnBrand} />
            ) : (
              <>
                <Ionicons name="notifications-outline" size={18} color={colors.textOnBrand} />
                <Text style={styles.primaryButtonText}>Send Test Alert</Text>
              </>
            )}
          </Pressable>

          {testFeedback ? (
            <Text
              style={
                testFeedback.kind === "success" ? styles.successText : styles.errorText
              }
            >
              {testFeedback.message}
            </Text>
          ) : null}
        </View>

        {/* Connection Configuration Card */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Connection Configuration</Text>
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>Environment</Text>
            <Text style={styles.metaValue}>{env.appEnv}</Text>
          </View>
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>API Base URL</Text>
            <Text style={styles.metaValue}>{env.apiBaseUrl}</Text>
          </View>
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>Realtime Namespace</Text>
            <Text style={styles.metaValue}>{env.socketNamespace}</Text>
          </View>
        </View>

        <Pressable
          style={[styles.logoutButton, loggingOut && styles.disabled]}
          onPress={() => void handleLogout()}
          disabled={loggingOut}
          accessibilityRole="button"
          accessibilityLabel="Sign Out"
        >
          <Ionicons name="log-out-outline" size={20} color={colors.error} />
          <Text style={styles.logoutText}>{loggingOut ? "Signing Out..." : "Sign Out"}</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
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
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  profileRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: radii.pill,
    backgroundColor: colors.brandYellow,
    alignItems: "center",
    justifyContent: "center",
  },
  profileCopy: {
    flex: 1,
    gap: 2,
  },
  profileName: {
    ...typography.titleSm,
    color: colors.textPrimary,
  },
  profileEmail: {
    ...typography.bodySm,
    color: colors.textSecondary,
  },
  profileRole: {
    ...typography.caption,
    color: colors.brandRed,
    fontWeight: "700",
  },
  sectionTitle: {
    ...typography.titleSm,
    color: colors.textPrimary,
  },
  statusBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.pill,
  },
  badgeSuccess: {
    backgroundColor: colors.successSoft,
  },
  badgeError: {
    backgroundColor: colors.errorSoft,
  },
  statusBadgeText: {
    ...typography.caption,
    fontWeight: "700",
  },
  inlineLoading: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  modeRow: {
    flexDirection: "row",
    gap: spacing.xs,
  },
  modePill: {
    flex: 1,
    paddingVertical: spacing.sm,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.background,
    alignItems: "center",
  },
  modePillActive: {
    backgroundColor: colors.brandRed,
    borderColor: colors.brandRed,
  },
  modePillText: {
    ...typography.caption,
    fontWeight: "700",
    color: colors.textSecondary,
  },
  modePillTextActive: {
    color: colors.textOnBrand,
  },
  scheduleRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  scheduleCol: {
    flex: 1,
    gap: 4,
  },
  scheduleInput: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    ...typography.bodySm,
    color: colors.textPrimary,
  },
  warningNote: {
    ...typography.caption,
    color: colors.warning,
  },
  feedbackText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  successText: {
    ...typography.caption,
    fontWeight: "600",
    color: colors.success,
  },
  errorText: {
    ...typography.caption,
    fontWeight: "600",
    color: colors.error,
  },
  permissionWarningBox: {
    backgroundColor: colors.warningSoft,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  primaryButton: {
    minHeight: 44,
    borderRadius: radii.pill,
    backgroundColor: colors.brandRed,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
  },
  primaryButtonText: {
    ...typography.label,
    color: colors.textOnBrand,
  },
  secondaryButton: {
    minHeight: 40,
    borderRadius: radii.pill,
    backgroundColor: colors.brandYellow,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
  },
  secondaryButtonText: {
    ...typography.label,
    color: colors.textOnYellow,
  },
  metaRow: {
    gap: 2,
  },
  metaLabel: {
    ...typography.caption,
    color: colors.textMuted,
  },
  metaValue: {
    ...typography.bodySm,
    color: colors.textPrimary,
  },
  logoutButton: {
    minHeight: 48,
    borderRadius: radii.pill,
    borderWidth: 1.5,
    borderColor: colors.error,
    backgroundColor: colors.errorSoft,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  logoutText: {
    ...typography.titleSm,
    color: colors.error,
  },
  disabled: {
    opacity: 0.6,
  },
  navRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.xs,
  },
  navIconWrap: {
    width: 36,
    height: 36,
    borderRadius: radii.md,
    backgroundColor: colors.brandRedSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  navCopy: {
    flex: 1,
    gap: 2,
  },
  navTitle: {
    ...typography.body,
    fontWeight: "600",
    color: colors.textPrimary,
  },
  navSubtitle: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  navDivider: {
    height: 1,
    backgroundColor: colors.border,
  },
});
