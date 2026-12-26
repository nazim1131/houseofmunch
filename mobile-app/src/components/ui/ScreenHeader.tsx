import { StyleSheet, Text, View } from "react-native";
import { colors, radii, spacing, typography } from "@/theme";

interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  badge?: string;
}

export function ScreenHeader({ title, subtitle, badge }: ScreenHeaderProps) {
  return (
    <View style={styles.container}>
      <View style={styles.row}>
        <Text style={styles.title}>{title}</Text>
        {badge ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{badge}</Text>
          </View>
        ) : null}
      </View>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.xs,
    marginBottom: spacing.lg,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  title: {
    ...typography.titleLg,
    color: colors.textPrimary,
    flexShrink: 1,
  },
  subtitle: {
    ...typography.bodySm,
    color: colors.textSecondary,
  },
  badge: {
    backgroundColor: colors.brandYellowSoft,
    borderWidth: 1,
    borderColor: colors.brandYellow,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
  },
  badgeText: {
    ...typography.caption,
    fontWeight: "700",
    color: colors.textOnYellow,
  },
});
