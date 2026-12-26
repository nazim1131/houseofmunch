import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { colors, radii, spacing, typography } from "@/theme";
import { formatInr } from "@/utils/formatters";
import type { TrendPoint } from "@/utils/reporting";

interface SalesTrendChartProps {
  points: TrendPoint[];
  metric: "revenue" | "orderCount";
}

const CHART_HEIGHT = 150;
const PADDING_X = 10;
const PADDING_TOP = 14;
const PADDING_BOTTOM = 10;

export function SalesTrendChart({ points, metric }: SalesTrendChartProps) {
  const [plotWidth, setPlotWidth] = useState(0);

  const values = points.map((p) => (metric === "revenue" ? p.revenue : p.orderCount));
  const maxVal = Math.max(0, ...values);
  const hasAnyNonZero = values.some((v) => v > 0);

  if (points.length === 0 || !hasAnyNonZero) {
    return (
      <View style={styles.emptyBox}>
        <Text style={styles.emptyText}>
          No paid {metric === "revenue" ? "sales" : "orders"} recorded in this period.
        </Text>
      </View>
    );
  }

  const usableHeight = CHART_HEIGHT - PADDING_TOP - PADDING_BOTTOM;
  const usableWidth = Math.max(1, plotWidth - PADDING_X * 2);

  const coords = points.map((pt, idx) => {
    const val = metric === "revenue" ? pt.revenue : pt.orderCount;
    const x =
      points.length === 1
        ? PADDING_X + usableWidth / 2
        : PADDING_X + (idx / (points.length - 1)) * usableWidth;
    const ratio = maxVal > 0 ? val / maxVal : 0;
    const y = PADDING_TOP + (1 - ratio) * usableHeight;
    return { x, y, val, label: pt.label };
  });

  const labelStep = Math.max(1, Math.ceil(points.length / 5));

  return (
    <View style={styles.wrapper}>
      <View style={styles.yAxisRow}>
        <Text style={styles.axisLabel}>
          Max: {metric === "revenue" ? formatInr(maxVal) : `${maxVal} orders`}
        </Text>
        <Text style={styles.axisLabel}>
          Mid: {metric === "revenue" ? formatInr(maxVal / 2) : `${Math.round(maxVal / 2)}`}
        </Text>
      </View>

      <View
        style={styles.plotArea}
        onLayout={(e) => {
          const w = e.nativeEvent.layout.width;
          if (w > 0 && w !== plotWidth) {
            setPlotWidth(w);
          }
        }}
      >
        {/* Horizontal Gridlines */}
        <View style={[styles.gridLine, { top: PADDING_TOP }]} />
        <View style={[styles.gridLine, { top: PADDING_TOP + usableHeight / 2 }]} />
        <View style={[styles.gridLine, { top: PADDING_TOP + usableHeight }]} />

        {plotWidth > 0 ? (
          <>
            {/* Connecting Line Segments */}
            {coords.slice(0, -1).map((curr, idx) => {
              const next = coords[idx + 1];
              if (!next) return null;
              const dx = next.x - curr.x;
              const dy = next.y - curr.y;
              const length = Math.hypot(dx, dy);
              const angleRad = Math.atan2(dy, dx);
              const midX = (curr.x + next.x) / 2;
              const midY = (curr.y + next.y) / 2;

              return (
                <View
                  key={`seg-${idx}`}
                  style={[
                    styles.lineSegment,
                    {
                      width: length,
                      left: midX - length / 2,
                      top: midY - 1,
                      transform: [{ rotate: `${angleRad}rad` }],
                    },
                  ]}
                />
              );
            })}

            {/* Data Point Dots */}
            {coords.map((pt, idx) => (
              <View
                key={`dot-${idx}`}
                style={[
                  styles.dot,
                  pt.val > 0 ? styles.dotActive : styles.dotZero,
                  {
                    left: pt.x - 4,
                    top: pt.y - 4,
                  },
                ]}
              />
            ))}
          </>
        ) : null}
      </View>

      <View style={styles.xAxisRow}>
        {points.map((pt, idx) => {
          const show = idx === 0 || idx === points.length - 1 || idx % labelStep === 0;
          return show ? (
            <Text key={`lbl-${pt.label}-${idx}`} style={styles.axisLabel}>
              {pt.label}
            </Text>
          ) : null;
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: spacing.xs,
  },
  yAxisRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  plotArea: {
    height: CHART_HEIGHT,
    backgroundColor: colors.background,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    position: "relative",
    overflow: "hidden",
  },
  gridLine: {
    position: "absolute",
    left: PADDING_X,
    right: PADDING_X,
    height: 1,
    backgroundColor: colors.border,
  },
  lineSegment: {
    position: "absolute",
    height: 2.5,
    backgroundColor: colors.brandRed,
    borderRadius: 2,
  },
  dot: {
    position: "absolute",
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: colors.surface,
  },
  dotActive: {
    backgroundColor: colors.brandRed,
  },
  dotZero: {
    backgroundColor: colors.borderStrong,
  },
  xAxisRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: spacing.xs,
  },
  axisLabel: {
    ...typography.caption,
    color: colors.textMuted,
  },
  emptyBox: {
    height: 110,
    backgroundColor: colors.background,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.md,
  },
  emptyText: {
    ...typography.bodySm,
    color: colors.textMuted,
    textAlign: "center",
  },
});
