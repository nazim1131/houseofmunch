import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import { useCallback, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/services/api-client";
import { dashboardKeys } from "@/services/dashboard-api";
import { productsApi, productsKeys } from "@/services/products-api";
import { colors, radii, spacing, typography } from "@/theme";
import type { ProductView } from "@/types/api";
import { formatInr } from "@/utils/formatters";
import { groupProductsByCategory } from "@/utils/product-availability";

function isRemoteImageUrl(uri: string | undefined): boolean {
  return Boolean(uri && (uri.startsWith("https://") || uri.startsWith("http://")));
}

export default function ProductManagementScreen() {
  const { status: authStatus } = useAuth();
  const queryClient = useQueryClient();

  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [searchInput, setSearchInput] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [feedback, setFeedback] = useState<{
    kind: "success" | "error";
    message: string;
  } | null>(null);
  const [updatingIds, setUpdatingIds] = useState<Record<string, boolean>>({});
  const inFlightIdsRef = useRef<Set<string>>(new Set());

  const categoriesQuery = useQuery({
    queryKey: productsKeys.categories(),
    queryFn: () => productsApi.listCategories(),
    enabled: authStatus === "authenticated",
    staleTime: 30_000,
  });

  const productsQuery = useQuery({
    queryKey: productsKeys.list({ page: 1, limit: 100 }),
    queryFn: () => productsApi.listProducts({ page: 1, limit: 100 }),
    enabled: authStatus === "authenticated",
    staleTime: 15_000,
  });

  const refetchAll = useCallback(async () => {
    await Promise.all([categoriesQuery.refetch(), productsQuery.refetch()]);
  }, [categoriesQuery, productsQuery]);

  useFocusEffect(
    useCallback(() => {
      if (authStatus === "authenticated") {
        void refetchAll();
      }
    }, [authStatus, refetchAll]),
  );

  const availabilityMutation = useMutation({
    mutationFn: async (vars: { product: ProductView; nextAvailable: boolean }) => {
      return productsApi.updateProductAvailability(vars.product.id || vars.product._id, vars.nextAvailable);
    },
    onSuccess: async (updated) => {
      setFeedback({
        kind: "success",
        message: `${updated.name} is now ${updated.available ? "Available" : "Sold Out"}.`,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: productsKeys.all }),
        queryClient.invalidateQueries({ queryKey: dashboardKeys.all }),
      ]);
    },
    onError: (error, vars) => {
      const message =
        error instanceof ApiError || error instanceof Error
          ? error.message
          : `Could not update availability for ${vars.product.name}.`;
      setFeedback({ kind: "error", message });
    },
    onSettled: (_data, _error, vars) => {
      const key = vars.product.id || vars.product._id;
      inFlightIdsRef.current.delete(key);
      setUpdatingIds((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    },
  });

  function handleToggleAvailability(product: ProductView, nextAvailable: boolean) {
    const key = product.id || product._id;
    if (inFlightIdsRef.current.has(key)) {
      return;
    }
    inFlightIdsRef.current.add(key);
    setUpdatingIds((prev) => ({ ...prev, [key]: true }));
    setFeedback(null);
    availabilityMutation.mutate({ product, nextAvailable });
  }

  async function handleRefresh() {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await refetchAll();
    } finally {
      setRefreshing(false);
    }
  }

  const categories = useMemo(() => categoriesQuery.data ?? [], [categoriesQuery.data]);
  const products = useMemo(() => productsQuery.data?.items ?? [], [productsQuery.data]);

  const groups = useMemo(
    () =>
      groupProductsByCategory(products, categories, {
        categorySlugOrId: selectedCategory,
        search: searchInput,
      }),
    [products, categories, selectedCategory, searchInput],
  );

  const availableCount = useMemo(
    () => products.filter((p) => p.available).length,
    [products],
  );

  if ((categoriesQuery.isLoading || productsQuery.isLoading) && products.length === 0) {
    return <LoadingState message="Loading menu products..." />;
  }

  const firstError = productsQuery.error ?? categoriesQuery.error;
  if (firstError && products.length === 0) {
    const isForbidden = firstError instanceof ApiError && firstError.isForbidden;
    return (
      <ErrorState
        title={isForbidden ? "Authorization Required" : "Unable to Load Products"}
        message={
          isForbidden
            ? "Your session is active, but this account lacks permission to manage products."
            : firstError.message || "Could not load products."
        }
        onRetry={() => {
          void handleRefresh();
        }}
      />
    );
  }

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            void handleRefresh();
          }}
          tintColor={colors.brandRed}
        />
      }
    >
      <View style={styles.summaryBanner}>
        <View style={styles.summaryCopy}>
          <Text style={styles.summaryTitle}>
            {availableCount} of {products.length} Items Available
          </Text>
          <Text style={styles.summarySubtitle}>
            Mark items Available or Sold Out. Changes reflect immediately on the customer menu and do
            not alter global Store Open/Close status.
          </Text>
        </View>
      </View>

      {feedback ? (
        <View
          style={[
            styles.feedbackBox,
            feedback.kind === "success" ? styles.feedbackSuccess : styles.feedbackError,
          ]}
        >
          <Ionicons
            name={feedback.kind === "success" ? "checkmark-circle" : "alert-circle"}
            size={18}
            color={feedback.kind === "success" ? colors.success : colors.error}
          />
          <Text
            style={[
              styles.feedbackText,
              { color: feedback.kind === "success" ? colors.success : colors.error },
            ]}
          >
            {feedback.message}
          </Text>
        </View>
      ) : null}

      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={18} color={colors.textMuted} />
        <TextInput
          style={styles.searchInput}
          value={searchInput}
          onChangeText={setSearchInput}
          placeholder="Search dish or category..."
          placeholderTextColor={colors.textMuted}
        />
        {searchInput.length > 0 ? (
          <Pressable onPress={() => setSearchInput("")} hitSlop={8}>
            <Ionicons name="close-circle" size={18} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipsRow}
      >
        <Pressable
          style={[styles.chip, selectedCategory === "ALL" && styles.chipActive]}
          onPress={() => setSelectedCategory("ALL")}
        >
          <Text style={[styles.chipText, selectedCategory === "ALL" && styles.chipTextActive]}>
            All ({products.length})
          </Text>
        </Pressable>
        {categories.map((cat) => {
          const active = selectedCategory === cat.id || selectedCategory === cat.slug;
          return (
            <Pressable
              key={cat.id}
              style={[styles.chip, active && styles.chipActive]}
              onPress={() => setSelectedCategory(cat.id)}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {cat.displayName || cat.name}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {groups.length === 0 ? (
        <EmptyState
          icon="fast-food-outline"
          title="No Matching Products"
          description="Try clearing your search or selecting All categories."
        />
      ) : (
        <View style={styles.groupsList}>
          {groups.map((group) => (
            <View key={group.categoryId} style={styles.groupSection}>
              <View style={styles.groupHeader}>
                <Text style={styles.groupTitle}>{group.categoryName}</Text>
                <Text style={styles.groupCount}>{group.products.length} items</Text>
              </View>

              <View style={styles.groupCard}>
                {group.products.map((product, idx) => {
                  const key = product.id || product._id;
                  const isUpdating = Boolean(updatingIds[key]);
                  const hasRemoteImg = isRemoteImageUrl(product.image);

                  return (
                    <View
                      key={key}
                      style={[
                        styles.productRow,
                        idx < group.products.length - 1 && styles.productDivider,
                      ]}
                    >
                      {hasRemoteImg ? (
                        <Image source={{ uri: product.image }} style={styles.thumb} />
                      ) : (
                        <View style={styles.thumbFallback}>
                          <Ionicons name="restaurant-outline" size={20} color={colors.brandRed} />
                        </View>
                      )}

                      <View style={styles.productInfo}>
                        <View style={styles.productTitleRow}>
                          <View
                            style={[
                              styles.vegDot,
                              { borderColor: product.veg ? colors.success : colors.error },
                            ]}
                          >
                            <View
                              style={[
                                styles.vegDotInner,
                                { backgroundColor: product.veg ? colors.success : colors.error },
                              ]}
                            />
                          </View>
                          <Text style={styles.productName} numberOfLines={2}>
                            {product.name}
                          </Text>
                        </View>

                        <Text style={styles.productMeta} numberOfLines={1}>
                          {group.categoryName}
                          {product.price !== null ? ` · ${formatInr(product.price)}` : ""}
                        </Text>

                        <View
                          style={[
                            styles.availBadge,
                            product.available ? styles.availBadgeOn : styles.availBadgeOff,
                          ]}
                        >
                          <Text
                            style={[
                              styles.availBadgeText,
                              { color: product.available ? colors.success : colors.error },
                            ]}
                          >
                            {product.available ? "Available" : "Sold Out"}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.switchWrap}>
                        {isUpdating ? (
                          <ActivityIndicator size="small" color={colors.brandRed} />
                        ) : (
                          <Switch
                            value={product.available}
                            onValueChange={(next) => handleToggleAvailability(product, next)}
                            disabled={isUpdating}
                            trackColor={{ false: colors.borderStrong, true: colors.success }}
                            thumbColor={colors.surface}
                            accessibilityLabel={`Toggle availability for ${product.name}`}
                          />
                        )}
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.xxxl,
    gap: spacing.md,
  },
  summaryBanner: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  summaryCopy: {
    gap: 4,
  },
  summaryTitle: {
    ...typography.titleSm,
    color: colors.textPrimary,
  },
  summarySubtitle: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  feedbackBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  feedbackSuccess: {
    backgroundColor: colors.successSoft,
    borderColor: colors.success,
  },
  feedbackError: {
    backgroundColor: colors.errorSoft,
    borderColor: colors.error,
  },
  feedbackText: {
    ...typography.bodySm,
    flex: 1,
    fontWeight: "600",
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    height: 44,
  },
  searchInput: {
    flex: 1,
    ...typography.bodySm,
    color: colors.textPrimary,
  },
  chipsRow: {
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: {
    backgroundColor: colors.brandRed,
    borderColor: colors.brandRed,
  },
  chipText: {
    ...typography.label,
    color: colors.textSecondary,
  },
  chipTextActive: {
    color: colors.textOnBrand,
  },
  groupsList: {
    gap: spacing.lg,
  },
  groupSection: {
    gap: spacing.xs,
  },
  groupHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.xs,
  },
  groupTitle: {
    ...typography.titleSm,
    color: colors.textPrimary,
  },
  groupCount: {
    ...typography.caption,
    color: colors.textMuted,
  },
  groupCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  productRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
  },
  productDivider: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  thumb: {
    width: 52,
    height: 52,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceMuted,
  },
  thumbFallback: {
    width: 52,
    height: 52,
    borderRadius: radii.md,
    backgroundColor: colors.brandRedSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  productInfo: {
    flex: 1,
    gap: 4,
  },
  productTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  vegDot: {
    width: 14,
    height: 14,
    borderRadius: 3,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  vegDotInner: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  productName: {
    ...typography.body,
    fontWeight: "600",
    color: colors.textPrimary,
    flex: 1,
  },
  productMeta: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  availBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radii.pill,
  },
  availBadgeOn: {
    backgroundColor: colors.successSoft,
  },
  availBadgeOff: {
    backgroundColor: colors.errorSoft,
  },
  availBadgeText: {
    ...typography.caption,
    fontWeight: "700",
  },
  switchWrap: {
    minWidth: 52,
    alignItems: "flex-end",
    justifyContent: "center",
  },
});
