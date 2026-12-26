import { useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { colors, radii, spacing, typography } from "@/theme";

interface ExtendPrepModalProps {
  visible: boolean;
  orderNumber: string | null;
  currentExtensionMinutes: number;
  submitting: boolean;
  onCancel: () => void;
  onConfirm: (addMinutes: number) => Promise<void> | void;
}

const INCREMENT_OPTIONS = [2, 5, 10] as const;
const MAX_EXTENSION_MINUTES = 10;

export function ExtendPrepModal({
  visible,
  orderNumber,
  currentExtensionMinutes,
  submitting,
  onCancel,
  onConfirm,
}: ExtendPrepModalProps) {
  const remainingCap = Math.max(0, MAX_EXTENSION_MINUTES - currentExtensionMinutes);
  const [selected, setSelected] = useState<number>(Math.min(5, remainingCap || 5));

  const validSelected = Math.min(selected, remainingCap);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>Extend Prep Time (#{orderNumber ?? ""})</Text>
          <Text style={styles.subtitle}>
            {remainingCap > 0
              ? `You can add up to ${remainingCap} more minute${remainingCap === 1 ? "" : "s"} (10 min max total).`
              : "Maximum 10-minute prep extension already applied."}
          </Text>

          {remainingCap > 0 ? (
            <View style={styles.optionsRow}>
              {INCREMENT_OPTIONS.map((mins) => {
                const disabledOption = mins > remainingCap;
                const active = validSelected === mins;
                return (
                  <Pressable
                    key={mins}
                    style={[
                      styles.optionPill,
                      active && styles.optionActive,
                      disabledOption && styles.optionDisabled,
                    ]}
                    disabled={disabledOption || submitting}
                    onPress={() => setSelected(mins)}
                  >
                    <Text
                      style={[
                        styles.optionText,
                        active && styles.optionTextActive,
                        disabledOption && styles.optionTextDisabled,
                      ]}
                    >
                      +{mins} min
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          <View style={styles.actions}>
            <Pressable
              style={[styles.button, styles.cancelBtn]}
              onPress={onCancel}
              disabled={submitting}
            >
              <Text style={styles.cancelText}>Close</Text>
            </Pressable>

            {remainingCap > 0 ? (
              <Pressable
                style={[styles.button, styles.confirmBtn, submitting && styles.disabled]}
                onPress={() => {
                  if (!submitting && validSelected > 0) {
                    void onConfirm(validSelected);
                  }
                }}
                disabled={submitting || validSelected <= 0}
              >
                {submitting ? (
                  <ActivityIndicator size="small" color={colors.textOnBrand} />
                ) : (
                  <Text style={styles.confirmText}>Add +{validSelected} min</Text>
                )}
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(31, 18, 12, 0.55)",
    justifyContent: "center",
    padding: spacing.lg,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing.xl,
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  title: {
    ...typography.titleMd,
    color: colors.textPrimary,
  },
  subtitle: {
    ...typography.bodySm,
    color: colors.textSecondary,
  },
  optionsRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  optionPill: {
    flex: 1,
    paddingVertical: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.background,
    alignItems: "center",
  },
  optionActive: {
    backgroundColor: colors.brandYellowSoft,
    borderColor: colors.brandYellow,
  },
  optionDisabled: {
    opacity: 0.4,
  },
  optionText: {
    ...typography.label,
    color: colors.textPrimary,
  },
  optionTextActive: {
    color: colors.textOnYellow,
  },
  optionTextDisabled: {
    color: colors.textMuted,
  },
  actions: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  button: {
    flex: 1,
    paddingVertical: spacing.md,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelBtn: {
    backgroundColor: colors.surfaceMuted,
  },
  cancelText: {
    ...typography.label,
    color: colors.textPrimary,
  },
  confirmBtn: {
    backgroundColor: colors.brandRed,
  },
  confirmText: {
    ...typography.label,
    color: colors.textOnBrand,
  },
  disabled: {
    opacity: 0.6,
  },
});
