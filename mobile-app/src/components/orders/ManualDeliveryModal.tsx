import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import type { OrderManualDispatchView, UpdateManualDeliveryPayload } from "@/types/api";
import { colors, radii, spacing, typography } from "@/theme";

interface ManualDeliveryModalProps {
  visible: boolean;
  orderNumber: string | null;
  initialDispatch?: OrderManualDispatchView;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (payload: UpdateManualDeliveryPayload) => Promise<void> | void;
}

const PARTNER_PRESETS = ["Uber", "Rapido", "Porter", "Self Delivery"];

export function ManualDeliveryModal({
  visible,
  orderNumber,
  initialDispatch,
  submitting,
  onClose,
  onSubmit,
}: ManualDeliveryModalProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      {visible ? (
        <ManualDeliveryModalBody
          key={`${orderNumber ?? "modal"}-${initialDispatch?.updatedAt ?? "new"}`}
          orderNumber={orderNumber}
          initialDispatch={initialDispatch}
          submitting={submitting}
          onClose={onClose}
          onSubmit={onSubmit}
        />
      ) : null}
    </Modal>
  );
}

function ManualDeliveryModalBody({
  orderNumber,
  initialDispatch,
  submitting,
  onClose,
  onSubmit,
}: Omit<ManualDeliveryModalProps, "visible">) {
  const [booked, setBooked] = useState(initialDispatch?.booked ?? true);
  const [partnerLabel, setPartnerLabel] = useState(initialDispatch?.partnerLabel ?? "");
  const [trackingReference, setTrackingReference] = useState(
    initialDispatch?.trackingReference ?? "",
  );
  const [notes, setNotes] = useState(initialDispatch?.notes ?? "");
  const [validationError, setValidationError] = useState<string | null>(null);

  async function handleSubmit() {
    if (submitting) return;
    const trimmedPartner = partnerLabel.trim();
    const trimmedTracking = trackingReference.trim();
    const trimmedNotes = notes.trim();

    if (booked && !trimmedPartner) {
      setValidationError("Enter or select a delivery partner label when marked as booked.");
      return;
    }

    setValidationError(null);
    await onSubmit({
      booked,
      ...(trimmedPartner ? { partnerLabel: trimmedPartner } : {}),
      ...(trimmedTracking ? { trackingReference: trimmedTracking } : {}),
      ...(trimmedNotes ? { notes: trimmedNotes } : {}),
    });
  }

  function handleClose() {
    if (submitting) return;
    setValidationError(null);
    onClose();
  }

  return (
    <KeyboardAvoidingView
      style={styles.backdrop}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
        <View style={styles.card}>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
            <Text style={styles.title}>Manual Delivery Dispatch</Text>
            <Text style={styles.subtitle}>
              Order #{orderNumber ?? ""} — Record details of a courier you booked manually (such as
              Uber or Rapido). Saving here does not automatically book a courier.
            </Text>

            <View style={styles.switchRow}>
              <View style={styles.switchLabelWrap}>
                <Text style={styles.label}>Delivery Booked</Text>
                <Text style={styles.helper}>
                  Turn on once you have arranged pickup with an external rider.
                </Text>
              </View>
              <Switch
                value={booked}
                onValueChange={(next) => {
                  setBooked(next);
                  if (!next) setValidationError(null);
                }}
                disabled={submitting}
                trackColor={{ false: colors.borderStrong, true: colors.brandRed }}
                thumbColor={colors.surface}
              />
            </View>

            <Text style={styles.label}>Delivery Partner Label</Text>
            <View style={styles.presetsRow}>
              {PARTNER_PRESETS.map((preset) => {
                const selected = partnerLabel.trim().toLowerCase() === preset.toLowerCase();
                return (
                  <Pressable
                    key={preset}
                    style={[styles.presetChip, selected && styles.presetChipActive]}
                    onPress={() => {
                      setPartnerLabel(preset);
                      if (validationError) setValidationError(null);
                    }}
                    disabled={submitting}
                  >
                    <Text style={[styles.presetText, selected && styles.presetTextActive]}>
                      {preset}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <TextInput
              style={styles.singleInput}
              value={partnerLabel}
              onChangeText={(text) => {
                setPartnerLabel(text);
                if (validationError && text.trim()) setValidationError(null);
              }}
              placeholder="e.g., Uber, Rapido, Shadowfax"
              placeholderTextColor={colors.textMuted}
              maxLength={100}
              editable={!submitting}
            />

            <Text style={styles.label}>Tracking Reference (Optional)</Text>
            <TextInput
              style={styles.singleInput}
              value={trackingReference}
              onChangeText={setTrackingReference}
              placeholder="Trip ID, tracking URL or rider phone"
              placeholderTextColor={colors.textMuted}
              maxLength={120}
              editable={!submitting}
            />

            <Text style={styles.label}>Dispatch Notes (Optional)</Text>
            <TextInput
              style={styles.multiInput}
              value={notes}
              onChangeText={setNotes}
              placeholder="e.g., Rider arriving in 5 mins, collect cash on delivery"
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
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>

              <Pressable
                style={[styles.button, styles.saveBtn, submitting && styles.disabled]}
                onPress={() => {
                  void handleSubmit();
                }}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator size="small" color={colors.textOnBrand} />
                ) : (
                  <Text style={styles.saveText}>Save Dispatch</Text>
                )}
              </Pressable>
            </View>
          </ScrollView>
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
    borderWidth: 1,
    borderColor: colors.border,
    maxHeight: "88%",
  },
  scrollContent: {
    gap: spacing.sm,
  },
  title: {
    ...typography.titleMd,
    color: colors.textPrimary,
  },
  subtitle: {
    ...typography.bodySm,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.background,
    borderRadius: radii.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.md,
  },
  switchLabelWrap: {
    flex: 1,
    gap: 2,
  },
  label: {
    ...typography.label,
    color: colors.textPrimary,
    marginTop: spacing.xs,
  },
  helper: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  presetsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs,
  },
  presetChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
  },
  presetChipActive: {
    backgroundColor: colors.brandRed,
    borderColor: colors.brandRed,
  },
  presetText: {
    ...typography.caption,
    color: colors.textPrimary,
    fontWeight: "600",
  },
  presetTextActive: {
    color: colors.textOnBrand,
  },
  singleInput: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    ...typography.body,
    color: colors.textPrimary,
  },
  multiInput: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.md,
    padding: spacing.md,
    minHeight: 76,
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
    marginTop: spacing.sm,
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
  saveBtn: {
    backgroundColor: colors.brandRed,
  },
  saveText: {
    ...typography.label,
    color: colors.textOnBrand,
  },
  disabled: {
    opacity: 0.6,
  },
});
