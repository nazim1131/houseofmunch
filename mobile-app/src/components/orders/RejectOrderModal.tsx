import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { colors, radii, spacing, typography } from "@/theme";

interface RejectOrderModalProps {
  visible: boolean;
  orderNumber: string | null;
  submitting: boolean;
  onCancel: () => void;
  onConfirm: (reason?: string) => Promise<void> | void;
}

export function RejectOrderModal({
  visible,
  orderNumber,
  submitting,
  onCancel,
  onConfirm,
}: RejectOrderModalProps) {
  const [reason, setReason] = useState("");

  async function handleConfirm() {
    if (submitting) return;
    const trimmed = reason.trim();
    await onConfirm(trimmed.length > 0 ? trimmed : undefined);
    setReason("");
  }

  function handleClose() {
    if (submitting) return;
    setReason("");
    onCancel();
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={styles.card}>
          <Text style={styles.title}>Reject Order #{orderNumber ?? ""}?</Text>
          <Text style={styles.subtitle}>
            This will reject the order and mark paid orders for refund according to backend rules.
          </Text>

          <Text style={styles.label}>Reason (Optional)</Text>
          <TextInput
            style={styles.input}
            value={reason}
            onChangeText={setReason}
            placeholder="e.g., Item out of stock or kitchen closing"
            placeholderTextColor={colors.textMuted}
            multiline
            maxLength={300}
            editable={!submitting}
          />

          <View style={styles.actions}>
            <Pressable
              style={[styles.button, styles.cancelBtn]}
              onPress={handleClose}
              disabled={submitting}
            >
              <Text style={styles.cancelText}>Keep Order</Text>
            </Pressable>

            <Pressable
              style={[styles.button, styles.rejectBtn, submitting && styles.disabled]}
              onPress={() => {
                void handleConfirm();
              }}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator size="small" color={colors.textOnBrand} />
              ) : (
                <Text style={styles.rejectText}>Confirm Reject</Text>
              )}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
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
  label: {
    ...typography.label,
    color: colors.textPrimary,
  },
  input: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.md,
    padding: spacing.md,
    minHeight: 84,
    textAlignVertical: "top",
    ...typography.body,
    color: colors.textPrimary,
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
  rejectBtn: {
    backgroundColor: colors.error,
  },
  rejectText: {
    ...typography.label,
    color: colors.textOnBrand,
  },
  disabled: {
    opacity: 0.6,
  },
});
