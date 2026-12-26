import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from "react-native";
import type { OwnerSessionView, PublicStoreStatusView } from "@/types/api";
import { colors, radii, spacing, typography } from "@/theme";
import { formatLocalDate } from "@/utils/formatters";

interface DashboardHeaderProps {
  session: OwnerSessionView | null;
  store?: PublicStoreStatusView;
  realtimeConnected: boolean;
  unreadCount?: number;
  isTogglingStore?: boolean;
  onToggleStore?: (nextOpen: boolean) => void;
  onPressNotifications: () => void;
  onPressSettings: () => void;
}

export function formatUnreadBadge(count: number | undefined): string | null {
  if (!count || count <= 0) return null;
  return count > 99 ? "99+" : String(count);
}

export function DashboardHeader({
  session,
  store,
  realtimeConnected,
  unreadCount = 0,
  isTogglingStore = false,
  onToggleStore,
  onPressNotifications,
  onPressSettings,
}: DashboardHeaderProps) {
  const firstName = session?.name?.trim().split(/\s+/)[0] || "Owner";
  const todayLabel = formatLocalDate(new Date());
  const storeOpen = store?.storeOpen ?? false;
  const manualOpen = store?.manualStoreOpen ?? storeOpen;
  const unreadLabel = formatUnreadBadge(unreadCount);

  return (
    <View style={styles.banner}>
      <View style={styles.topRow}>
        <View style={styles.brandGroup}>
          <View style={styles.logoCircle}>
            <Image
              source={require("../../../assets/icon.png")}
              style={styles.logoImage}
              resizeMode="contain"
              accessibilityLabel="House of Munch logo"
            />
          </View>
          <View style={styles.brandCopy}>
            <Text style={styles.brandName} numberOfLines={1}>
              {store?.businessName || "House of Munch"}
            </Text>
            <Text style={styles.greeting} numberOfLines={1}>
              Welcome back, {firstName}
            </Text>
          </View>
        </View>

        <View style={styles.actionsRow}>
          <Pressable
            style={styles.iconButton}
            onPress={onPressNotifications}
            accessibilityRole="button"
            accessibilityLabel={
              unreadLabel ? `Notifications (${unreadLabel} unread)` : "Notifications"
            }
          >
            <Ionicons name="notifications-outline" size={20} color={colors.textOnBrand} />
            {unreadLabel ? (
              <View style={styles.bellBadge}>
                <Text style={styles.bellBadgeText}>{unreadLabel}</Text>
              </View>
            ) : null}
          </Pressable>
          <Pressable
            style={styles.iconButton}
            onPress={onPressSettings}
            accessibilityRole="button"
            accessibilityLabel="Profile and Settings"
          >
            <Ionicons name="settings-outline" size={20} color={colors.textOnBrand} />
          </Pressable>
        </View>
      </View>

      <View style={styles.metaRow}>
        <View style={styles.datePill}>
          <Ionicons name="calendar-outline" size={14} color={colors.textOnYellow} />
          <Text style={styles.dateText}>{todayLabel}</Text>
        </View>

        <View style={styles.statusPills}>
          {store ? (
            <Pressable
              style={[
                styles.storePill,
                storeOpen ? styles.storeOpenPill : styles.storeClosedPill,
              ]}
              disabled={!onToggleStore || isTogglingStore}
              onPress={() => onToggleStore?.(!manualOpen)}
              accessibilityRole="button"
              accessibilityLabel={
                storeOpen ? "Kitchen Open, tap to toggle" : "Kitchen Closed, tap to toggle"
              }
            >
              {isTogglingStore ? (
                <ActivityIndicator
                  size="small"
                  color={storeOpen ? colors.success : colors.error}
                />
              ) : (
                <View
                  style={[
                    styles.dot,
                    { backgroundColor: storeOpen ? colors.success : colors.error },
                  ]}
                />
              )}
              <Text
                style={[
                  styles.storeText,
                  { color: storeOpen ? colors.success : colors.error },
                ]}
              >
                {storeOpen ? "Kitchen Open" : "Kitchen Closed"}
              </Text>
              {onToggleStore ? (
                <Ionicons
                  name="swap-horizontal-outline"
                  size={13}
                  color={storeOpen ? colors.success : colors.error}
                />
              ) : null}
            </Pressable>
          ) : null}

          <View style={styles.livePill}>
            <View
              style={[
                styles.dot,
                { backgroundColor: realtimeConnected ? colors.brandYellow : colors.borderStrong },
              ]}
            />
            <Text style={styles.liveText}>{realtimeConnected ? "Live" : "Offline"}</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: colors.brandRed,
    borderRadius: radii.xl,
    padding: spacing.lg,
    gap: spacing.md,
    borderBottomWidth: 4,
    borderBottomColor: colors.brandYellow,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  brandGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    flex: 1,
  },
  logoCircle: {
    width: 46,
    height: 46,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    padding: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  logoImage: {
    width: "100%",
    height: "100%",
  },
  brandCopy: {
    flex: 1,
    gap: 2,
  },
  brandName: {
    ...typography.titleMd,
    color: colors.textOnBrand,
  },
  greeting: {
    ...typography.bodySm,
    color: colors.brandYellowSoft,
  },
  actionsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: radii.pill,
    backgroundColor: colors.brandRedDark,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
  },
  bellBadge: {
    position: "absolute",
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: radii.pill,
    backgroundColor: colors.brandYellow,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: colors.brandRed,
  },
  bellBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    color: colors.textOnYellow,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  datePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    backgroundColor: colors.brandYellow,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  dateText: {
    ...typography.caption,
    fontWeight: "700",
    color: colors.textOnYellow,
  },
  statusPills: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  storePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  storeOpenPill: {
    backgroundColor: colors.successSoft,
  },
  storeClosedPill: {
    backgroundColor: colors.errorSoft,
  },
  storeText: {
    ...typography.caption,
    fontWeight: "700",
  },
  livePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: colors.brandRedDark,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  liveText: {
    ...typography.caption,
    fontWeight: "700",
    color: colors.textOnBrand,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: radii.pill,
  },
});
