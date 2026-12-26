import { Ionicons } from "@expo/vector-icons";
import { Link, type Href } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, radii, spacing, typography } from "@/theme";
import { EmptyState } from "@/components/ui/EmptyState";
import { ScreenHeader } from "@/components/ui/ScreenHeader";

export interface PlaceholderActionLink {
  label: string;
  href: Href;
  description?: string;
}

interface PlaceholderScreenProps {
  title: string;
  subtitle: string;
  phaseBadge?: string;
  icon: keyof typeof Ionicons.glyphMap;
  emptyTitle: string;
  emptyDescription: string;
  plannedNotes: readonly string[];
  links?: readonly PlaceholderActionLink[];
}

export function PlaceholderScreen({
  title,
  subtitle,
  phaseBadge = "Phase 1 Shell",
  icon,
  emptyTitle,
  emptyDescription,
  plannedNotes,
  links = [],
}: PlaceholderScreenProps) {
  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.content}>
        <ScreenHeader title={title} subtitle={subtitle} badge={phaseBadge} />
        <EmptyState icon={icon} title={emptyTitle} description={emptyDescription} />

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Planned Integration Scope</Text>
          {plannedNotes.map((note) => (
            <View key={note} style={styles.bulletRow}>
              <View style={styles.bulletDot} />
              <Text style={styles.bulletText}>{note}</Text>
            </View>
          ))}
        </View>

        {links.length > 0 ? (
          <View style={styles.linksSection}>
            <Text style={styles.sectionTitle}>Navigation Preview</Text>
            {links.map((item) => (
              <Link key={String(item.href)} href={item.href} asChild>
                <Pressable style={styles.linkCard} accessibilityRole="button">
                  <View style={styles.linkCopy}>
                    <Text style={styles.linkLabel}>{item.label}</Text>
                    {item.description ? (
                      <Text style={styles.linkDescription}>{item.description}</Text>
                    ) : null}
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.brandRed} />
                </Pressable>
              </Link>
            ))}
          </View>
        ) : null}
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
    gap: spacing.sm,
  },
  cardTitle: {
    ...typography.titleSm,
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  bulletRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
  },
  bulletDot: {
    width: 6,
    height: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.brandRed,
    marginTop: 7,
  },
  bulletText: {
    ...typography.bodySm,
    color: colors.textSecondary,
    flex: 1,
  },
  linksSection: {
    gap: spacing.sm,
  },
  sectionTitle: {
    ...typography.label,
    color: colors.textMuted,
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  linkCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  linkCopy: {
    flex: 1,
    gap: 2,
  },
  linkLabel: {
    ...typography.titleSm,
    color: colors.textPrimary,
  },
  linkDescription: {
    ...typography.caption,
    color: colors.textSecondary,
  },
});
