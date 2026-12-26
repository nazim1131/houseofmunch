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

interface CancelOrderModalProps {
  visible: boolean;
  orderNumber: string | null;
  submitting: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void> | void;
}

export function CancelOrderModal({
  visible,
  orderNumber,
  submitting,
  onClose,
  onConfirm,
}: CancelOrderModalProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      {visible ? (
        <CancelOrderModalBody
          key={orderNumber ?? "cancel-modal"}
          orderNumber={orderNumber}
          submitting={submitting}
          onClose={onClose}
          onConfirm={onConfirm}
        />
      ) : null}
    </Modal>
  );
}

function CancelOrderModalBody({
  orderNumber,
  submitting,
  onClose,
  onConfirm,
}: Omit<CancelOrderModalProps, "visible">) {
  const [reason, setReason] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);

  async function handleConfirm() {
    if (submitting) return;
    const trimmed = reason.trim();
    if (!trimmed) {
      setValidationError("Please enter a cancellation reason before confirming.");
      return;
    }
    setValidationError(null);
    await onConfirm(trimmed);
    setReason("");
  }

  function handleClose() {
    if (submitting) return;
    setReason("");
    setValidationError(null);
    onClose();
  }

  return (
    <KeyboardAvoidingView
      style={styles.backdrop}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
        <View style={styles.card}>
          <Text style={styles.title}>Cancel Order #{orderNumber ?? ""}?</Text>
          <Text style={styles.subtitle}>
            Only confirmed orders before preparation starts can be cancelled. Paid orders will follow
            backend refund rules.
          </Text>

          <Text style={styles.label}>Cancellation Reason (Required)</Text>
          <TextInput
            style={styles.input}
            value={reason}
            onChangeText={(text) => {
              setReason(text);
              if (validationError && text.trim()) {
                setValidationError(null);
              }
            }}
            placeholder="e.g., Customer requested cancellation or kitchen unavailable"
            placeholderTextColor={colors.textMuted}
            multiline
            maxLength={300}
            editable={!submitting}
          />
          {validationError ? <Text style={styles.errorText}>{validationError}</Text> : null}

          <View style={styles.actions}>
            <Pressable
              style={[styles.button, styles.cancelBtn]}
              onPress={handleClose}
              disabled={submitting}
            >
              <Text style={styles.cancelText}>Keep Order</Text>
            </Pressable>

            <Pressable
              style={[styles.button, styles.confirmBtn, submitting && styles.disabled]}
              onPress={() => {
                void handleConfirm();
              }}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator size="small" color={colors.textOnBrand} />
              ) : (
                <Text style={styles.confirmText}>Confirm Cancel</Text>
              )}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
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
  errorText: {
    ...typography.caption,
    color: colors.error,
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
    backgroundColor: colors.error,
  },
  confirmText: {
    ...typography.label,
    color: colors.textOnBrand,
  },
  disabled: {
    opacity: 0.6,
  },
});
