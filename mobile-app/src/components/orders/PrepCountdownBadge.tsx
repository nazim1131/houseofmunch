import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { AppState, StyleSheet, Text, View } from "react-native";
import { colors, radii, spacing, typography } from "@/theme";
import {
  computeRemainingPrepMs,
  computeServerClockOffsetMs,
  formatPrepCountdown,
} from "@/utils/countdown";

interface PrepCountdownBadgeProps {
  estimatedReadyAt?: string;
  serverTime?: string;
  prepMinutes?: number;
  prepExtensionMinutes?: number;
}

export function PrepCountdownBadge({
  estimatedReadyAt,
  serverTime,
  prepMinutes,
  prepExtensionMinutes,
}: PrepCountdownBadgeProps) {
  const [remainingMs, setRemainingMs] = useState<number | null>(null);

  useEffect(() => {
    const serverOffsetMs = computeServerClockOffsetMs(serverTime, Date.now());
    const update = () => {
      setRemainingMs(computeRemainingPrepMs(estimatedReadyAt, serverOffsetMs, Date.now()));
    };

    const initialTimer = setTimeout(update, 0);
    const interval = setInterval(update, 1000);
    const sub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        update();
      }
    });

    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
      sub.remove();
    };
  }, [estimatedReadyAt, serverTime]);

  const { text, isOverdue } = formatPrepCountdown(remainingMs);
  const totalLabel =
    typeof prepMinutes === "number"
      ? `${prepMinutes + (prepExtensionMinutes ?? 0)}m target`
      : null;

  return (
    <View style={[styles.badge, isOverdue ? styles.overdueBadge : styles.activeBadge]}>
      <Ionicons
        name={isOverdue ? "alert-circle-outline" : "timer-outline"}
        size={15}
        color={isOverdue ? colors.error : colors.textOnYellow}
      />
      <Text style={[styles.text, isOverdue ? styles.overdueText : styles.activeText]}>
        {text}
      </Text>
      {totalLabel ? (
        <Text style={[styles.meta, isOverdue ? styles.overdueText : styles.activeText]}>
          ({totalLabel})
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.pill,
    alignSelf: "flex-start",
  },
  activeBadge: {
    backgroundColor: colors.brandYellowSoft,
    borderWidth: 1,
    borderColor: colors.brandYellow,
  },
  overdueBadge: {
    backgroundColor: colors.errorSoft,
    borderWidth: 1,
    borderColor: colors.error,
  },
  text: {
    ...typography.label,
  },
  meta: {
    ...typography.caption,
    opacity: 0.85,
  },
  activeText: {
    color: colors.textOnYellow,
  },
  overdueText: {
    color: colors.error,
  },
});
