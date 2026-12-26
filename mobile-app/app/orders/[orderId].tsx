import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  CancelOrderModal,
  ExtendPrepModal,
  ManualDeliveryModal,
  PrepCountdownBadge,
  RejectOrderModal,
} from "@/components/orders";
import { ErrorState, LoadingState } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useOrderMutations } from "@/hooks/useOrderMutations";
import { ApiError } from "@/services/api-client";
import { ordersApi, ordersKeys } from "@/services/orders-api";
import { colors, radii, spacing, typography } from "@/theme";
import {
  buildCompleteDeliveryAddress,
  buildGoogleMapsUrl,
  getValidCoordinates,
} from "@/utils/delivery-details";
import {
  formatInr,
  formatLocalDate,
  formatLocalTime,
  getOrderStatusBadge,
  getPaymentStatusBadge,
  type StatusTone,
} from "@/utils/formatters";

function getToneColors(tone: StatusTone): { bg: string; text: string } {
  switch (tone) {
    case "success":
      return { bg: colors.successSoft, text: colors.success };
    case "warning":
      return { bg: colors.warningSoft, text: colors.warning };
    case "error":
      return { bg: colors.errorSoft, text: colors.error };
    case "info":
      return { bg: colors.infoSoft, text: colors.info };
    case "neutral":
    default:
      return { bg: colors.surfaceMuted, text: colors.textSecondary };
  }
}

export default function OrderDetailsScreen() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const { status: authStatus } = useAuth();
  const {
    transitionOrder,
    extendPrepTime,
    cancelOrder,
    updateManualDelivery,
    archiveOrder,
    restoreOrder,
    isTransitioning,
    isExtendingPrep,
    isCancelling,
    isUpdatingDelivery,
    isArchiving,
    isRestoring,
  } = useOrderMutations();

  const [refreshing, setRefreshing] = useState(false);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [showExtendModal, setShowExtendModal] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [showDispatchModal, setShowDispatchModal] = useState(false);
  const [openingMap, setOpeningMap] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState<"address" | "coords" | null>(null);

  const safeOrderId = typeof orderId === "string" ? orderId : "";

  const orderQuery = useQuery({
    queryKey: ordersKeys.detail(safeOrderId),
    queryFn: () => ordersApi.getOrder(safeOrderId),
    enabled: authStatus === "authenticated" && safeOrderId.length > 0,
    staleTime: 10_000,
  });

  async function handleRefresh() {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await orderQuery.refetch();
    } finally {
      setRefreshing(false);
    }
  }

  if (orderQuery.isLoading && !orderQuery.data) {
    return <LoadingState message="Loading order details..." />;
  }

  if (orderQuery.error && !orderQuery.data) {
    const isForbidden =
      orderQuery.error instanceof ApiError && orderQuery.error.isForbidden;
    return (
      <ErrorState
        title={isForbidden ? "Authorization Required" : "Unable to Load Order"}
        message={
          isForbidden
            ? "Your session is active, but you lack permission to view this order."
            : orderQuery.error.message || "Could not load order details."
        }
        onRetry={() => {
          void orderQuery.refetch();
        }}
      />
    );
  }

  const order = orderQuery.data;
  if (!order) {
    return (
      <ErrorState
        title="Order Not Found"
        message="We could not locate this order record."
        onRetry={() => {
          void orderQuery.refetch();
        }}
      />
    );
  }

  const orderBadge = getOrderStatusBadge(order.status, order.displayStatus);
  const paymentBadge = getPaymentStatusBadge(order.paymentStatus);
  const orderTone = getToneColors(orderBadge.tone);
  const paymentTone = getToneColors(paymentBadge.tone);
  const mutating =
    isTransitioning ||
    isExtendingPrep ||
    isCancelling ||
    isUpdatingDelivery ||
    isArchiving ||
    isRestoring;

  function confirmArchive() {
    if (mutating || !order) return;
    Alert.alert(
      "Archive Order?",
      `Archive order #${order.orderNumber}? It will be hidden from active lists and can be restored anytime from Order History → Archived.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Archive Order",
          style: "destructive",
          onPress: () => {
            void archiveOrder({
              orderMongoId: order._id || order.id,
              orderNumber: order.orderNumber,
            });
          },
        },
      ],
    );
  }

  function confirmRestore() {
    if (mutating || !order) return;
    Alert.alert(
      "Restore Order?",
      `Restore archived order #${order.orderNumber} back to active order views?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Restore Order",
          onPress: () => {
            void restoreOrder({
              orderMongoId: order._id || order.id,
              orderNumber: order.orderNumber,
            });
          },
        },
      ],
    );
  }

  function confirmComplete() {
    if (mutating || !order) return;
    Alert.alert(
      "Complete Order?",
      `Confirm order #${order.orderNumber} has been handed off and completed?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Complete Order",
          onPress: () => {
            void transitionOrder({
              idOrNumber: order.orderNumber,
              status: "COMPLETED",
            });
          },
        },
      ],
    );
  }

  const timelineEntries = [
    { label: "Order Created", value: order.createdAt },
    { label: "Preparation Started", value: order.preparingAt },
    { label: "Estimated Ready", value: order.estimatedReadyAt },
    { label: "Marked Ready", value: order.readyAt },
    { label: "Last Updated", value: order.updatedAt },
  ].filter((entry) => Boolean(entry.value));

  const deliveryDisplay = buildCompleteDeliveryAddress(order.delivery);
  const deliveryCoords = getValidCoordinates(order.delivery);
  const mapsTarget = buildGoogleMapsUrl(order.delivery);

  async function handleCopyDeliveryText(
    text: string | null,
    kind: "address" | "coords",
    title: string,
  ) {
    if (!text) return;
    try {
      const rn = await import("react-native");
      const legacyClipboard = (
        rn as unknown as { Clipboard?: { setString?: (value: string) => void } }
      ).Clipboard;
      if (typeof legacyClipboard?.setString === "function") {
        legacyClipboard.setString(text);
        setCopyFeedback(kind);
        setTimeout(() => setCopyFeedback((prev) => (prev === kind ? null : prev)), 2500);
        return;
      }
      await Share.share({ title, message: text });
      setCopyFeedback(kind);
      setTimeout(() => setCopyFeedback((prev) => (prev === kind ? null : prev)), 2500);
    } catch {
      Alert.alert("Copy Unavailable", "Please long-press the text to copy it manually.");
    }
  }

  async function handleOpenMap() {
    if (!mapsTarget || openingMap) return;
    setOpeningMap(true);
    try {
      const supported = await Linking.canOpenURL(mapsTarget.url);
      if (!supported) {
        Alert.alert(
          "Maps Unavailable",
          "Could not find a maps app or browser to open this location.",
        );
        return;
      }
      await Linking.openURL(mapsTarget.url);
    } catch {
      Alert.alert("Unable to Open Map", "Failed to launch Google Maps for this delivery location.");
    } finally {
      setOpeningMap(false);
    }
  }

  return (
    <>
      <Stack.Screen options={{ title: `Order #${order.orderNumber}` }} />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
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
        <View style={styles.card}>
          <View style={styles.headerTop}>
            <View>
              <Text style={styles.orderNumber}>#{order.orderNumber}</Text>
              <Text style={styles.placedText}>
                Placed {formatLocalDate(order.createdAt)} at {formatLocalTime(order.createdAt)}
              </Text>
            </View>
            <Text style={styles.totalHero}>{formatInr(order.total)}</Text>
          </View>

          <View style={styles.badgesRow}>
            <View style={[styles.badge, { backgroundColor: orderTone.bg }]}>
              <Text style={[styles.badgeText, { color: orderTone.text }]}>
                {orderBadge.label}
              </Text>
            </View>
            <View style={[styles.badge, { backgroundColor: paymentTone.bg }]}>
              <Text style={[styles.badgeText, { color: paymentTone.text }]}>
                Payment: {paymentBadge.label}
              </Text>
            </View>
            {order.isArchived ? (
              <View style={[styles.badge, { backgroundColor: colors.warningSoft }]}>
                <Text style={[styles.badgeText, { color: colors.warning }]}>Archived</Text>
              </View>
            ) : null}
          </View>

          {order.status === "PREPARING" ? (
            <PrepCountdownBadge
              estimatedReadyAt={order.estimatedReadyAt}
              serverTime={order.serverTime}
              prepMinutes={order.prepMinutes}
              prepExtensionMinutes={order.prepExtensionMinutes}
            />
          ) : null}
        </View>

        {/* Stage-driven operational actions */}
        {(order.status === "PENDING_ACCEPTANCE" && order.paymentStatus === "PAID") ||
        order.status === "CONFIRMED" ||
        order.status === "PREPARING" ||
        order.status === "READY" ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Order Actions</Text>
            <View style={styles.actionsRow}>
              {order.status === "PENDING_ACCEPTANCE" && order.paymentStatus === "PAID" ? (
                <>
                  <Pressable
                    style={[styles.btn, styles.rejectBtn, mutating && styles.disabled]}
                    disabled={mutating}
                    onPress={() => setShowRejectModal(true)}
                  >
                    <Text style={styles.rejectBtnText}>Reject</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.btn, styles.primaryBtn, mutating && styles.disabled]}
                    disabled={mutating}
                    onPress={() => {
                      void transitionOrder({
                        idOrNumber: order.orderNumber,
                        status: "CONFIRMED",
                      });
                    }}
                  >
                    {isTransitioning ? (
                      <ActivityIndicator size="small" color={colors.textOnBrand} />
                    ) : (
                      <Text style={styles.primaryBtnText}>Accept Order</Text>
                    )}
                  </Pressable>
                </>
              ) : null}

              {order.status === "CONFIRMED" ? (
                <>
                  <Pressable
                    style={[styles.btn, styles.rejectBtn, mutating && styles.disabled]}
                    disabled={mutating}
                    onPress={() => setShowCancelModal(true)}
                  >
                    <Text style={styles.rejectBtnText}>Cancel Order</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.btn, styles.primaryBtn, mutating && styles.disabled]}
                    disabled={mutating}
                    onPress={() => {
                      void transitionOrder({
                        idOrNumber: order.orderNumber,
                        status: "PREPARING",
                      });
                    }}
                  >
                    {isTransitioning ? (
                      <ActivityIndicator size="small" color={colors.textOnBrand} />
                    ) : (
                      <Text style={styles.primaryBtnText}>Start Preparation</Text>
                    )}
                  </Pressable>
                </>
              ) : null}

              {order.status === "PREPARING" ? (
                <>
                  <Pressable
                    style={[styles.btn, styles.secondaryBtn, mutating && styles.disabled]}
                    disabled={mutating || order.prepExtensionMinutes >= 10}
                    onPress={() => setShowExtendModal(true)}
                  >
                    <Text style={styles.secondaryBtnText}>
                      {order.prepExtensionMinutes >= 10 ? "Max Extended" : "Extend Prep"}
                    </Text>
                  </Pressable>
                  <Pressable
                    style={[styles.btn, styles.successBtn, mutating && styles.disabled]}
                    disabled={mutating}
                    onPress={() => {
                      void transitionOrder({
                        idOrNumber: order.orderNumber,
                        status: "READY",
                      });
                    }}
                  >
                    {isTransitioning ? (
                      <ActivityIndicator size="small" color={colors.textOnBrand} />
                    ) : (
                      <Text style={styles.primaryBtnText}>Mark Ready</Text>
                    )}
                  </Pressable>
                </>
              ) : null}

              {order.status === "READY" ? (
                <Pressable
                  style={[styles.btn, styles.successBtn, mutating && styles.disabled]}
                  disabled={mutating}
                  onPress={confirmComplete}
                >
                  {isTransitioning ? (
                    <ActivityIndicator size="small" color={colors.textOnBrand} />
                  ) : (
                    <Text style={styles.primaryBtnText}>Complete Order</Text>
                  )}
                </Pressable>
              ) : null}
            </View>
          </View>
        ) : null}

        {/* Customer Details */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Customer Details</Text>
          <View style={styles.infoRow}>
            <Ionicons name="person-outline" size={16} color={colors.brandRed} />
            <Text style={styles.infoText}>{order.customer?.name || "—"}</Text>
          </View>
          {order.customer?.phone ? (
            <View style={styles.infoRow}>
              <Ionicons name="call-outline" size={16} color={colors.brandRed} />
              <Text style={styles.infoText}>{order.customer.phone}</Text>
            </View>
          ) : null}
          {order.customer?.email ? (
            <View style={styles.infoRow}>
              <Ionicons name="mail-outline" size={16} color={colors.brandRed} />
              <Text style={styles.infoText}>{order.customer.email}</Text>
            </View>
          ) : null}
        </View>

        {/* Ordered Items Snapshot */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Ordered Items</Text>
          {(order.items ?? []).map((item, idx) => (
            <View
              key={`${item.productId}-${idx}`}
              style={[
                styles.itemRow,
                idx < (order.items?.length ?? 0) - 1 && styles.rowDivider,
              ]}
            >
              <View style={styles.itemCopy}>
                <Text style={styles.itemName}>
                  {item.quantity} × {item.name}
                </Text>
                {item.addOns && item.addOns.length > 0 ? (
                  <Text style={styles.itemMeta}>
                    Add-ons: {item.addOns.map((a) => `${a.name} (${formatInr(a.price)})`).join(", ")}
                  </Text>
                ) : null}
                {item.note ? <Text style={styles.itemNote}>Note: {item.note}</Text> : null}
              </View>
              <Text style={styles.itemPrice}>{formatInr(item.lineTotal)}</Text>
            </View>
          ))}

          {order.orderNotes ? (
            <View style={styles.notesBox}>
              <Text style={styles.notesLabel}>Order Notes</Text>
              <Text style={styles.notesText}>{order.orderNotes}</Text>
            </View>
          ) : null}
        </View>

        {/* Pricing Breakdown */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Pricing & Payment</Text>
          <View style={styles.priceRow}>
            <Text style={styles.priceLabel}>Items Subtotal</Text>
            <Text style={styles.priceValue}>
              {formatInr(order.itemsSubtotal ?? order.subtotal ?? order.total)}
            </Text>
          </View>
          {(order.addOnsSubtotal ?? 0) > 0 ? (
            <View style={styles.priceRow}>
              <Text style={styles.priceLabel}>Add-ons</Text>
              <Text style={styles.priceValue}>{formatInr(order.addOnsSubtotal)}</Text>
            </View>
          ) : null}
          {(order.deliveryFee ?? 0) > 0 ? (
            <View style={styles.priceRow}>
              <Text style={styles.priceLabel}>Delivery Charge</Text>
              <Text style={styles.priceValue}>{formatInr(order.deliveryFee)}</Text>
            </View>
          ) : null}
          {(order.taxLines ?? []).map((tax) => (
            <View key={tax.id} style={styles.priceRow}>
              <Text style={styles.priceLabel}>
                {tax.label} ({tax.ratePercent}%)
              </Text>
              <Text style={styles.priceValue}>{formatInr(tax.amount)}</Text>
            </View>
          ))}
          {(!order.taxLines || order.taxLines.length === 0) && (order.taxTotal ?? 0) > 0 ? (
            <View style={styles.priceRow}>
              <Text style={styles.priceLabel}>Taxes</Text>
              <Text style={styles.priceValue}>{formatInr(order.taxTotal)}</Text>
            </View>
          ) : null}

          <View style={[styles.priceRow, styles.totalRow]}>
            <Text style={styles.totalLabel}>Final Total</Text>
            <Text style={styles.totalValue}>{formatInr(order.total)}</Text>
          </View>

          <View style={styles.paymentMeta}>
            <Text style={styles.metaLine}>
              Payment Method: {order.paymentMethod || "Online (Razorpay)"}
            </Text>
            {order.razorpayPaymentId ? (
              <Text style={styles.metaLine}>Payment ID: {order.razorpayPaymentId}</Text>
            ) : null}
            {order.refundStatus ? (
              <Text style={styles.metaLine}>Refund Status: {order.refundStatus}</Text>
            ) : null}
            {order.rejectionReason ? (
              <Text style={styles.metaLine}>Rejection Reason: {order.rejectionReason}</Text>
            ) : null}
            {order.cancellationReason ? (
              <Text style={styles.metaLine}>Cancellation Reason: {order.cancellationReason}</Text>
            ) : null}
          </View>
        </View>

        {/* Delivery Address */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Delivery Address</Text>

          {deliveryDisplay.primaryAddress ? (
            <Text selectable style={styles.addressText}>
              {deliveryDisplay.primaryAddress}
            </Text>
          ) : (
            <Text style={styles.metaLine}>Delivery address unavailable.</Text>
          )}

          {deliveryDisplay.mapAreaAddress ? (
            <Text selectable style={styles.metaLine}>
              Map Area: {deliveryDisplay.mapAreaAddress}
            </Text>
          ) : null}
          {deliveryDisplay.landmark ? (
            <Text selectable style={styles.metaLine}>
              Landmark: {deliveryDisplay.landmark}
            </Text>
          ) : null}
          {deliveryDisplay.contact ? (
            <Text selectable style={styles.metaLine}>
              Handoff Contact: {deliveryDisplay.contact}
            </Text>
          ) : null}
          {deliveryDisplay.mapPinLabel ? (
            <Text selectable style={styles.metaLine}>
              Pin Label: {deliveryDisplay.mapPinLabel}
            </Text>
          ) : null}
          {deliveryDisplay.deliveryInstructions ? (
            <Text selectable style={styles.metaLine}>
              Instructions: {deliveryDisplay.deliveryInstructions}
            </Text>
          ) : null}

          <View style={styles.coordsBox}>
            {deliveryCoords ? (
              <>
                <Text selectable style={styles.coordLine}>
                  Latitude: {deliveryCoords.latitudeText}
                </Text>
                <Text selectable style={styles.coordLine}>
                  Longitude: {deliveryCoords.longitudeText}
                </Text>
              </>
            ) : (
              <Text style={styles.metaLine}>Location coordinates unavailable</Text>
            )}
          </View>

          <View style={styles.deliveryActionsRow}>
            <Pressable
              style={[
                styles.deliveryActionBtn,
                styles.mapActionBtn,
                (!mapsTarget || openingMap) && styles.disabled,
              ]}
              disabled={!mapsTarget || openingMap}
              onPress={() => {
                void handleOpenMap();
              }}
            >
              {openingMap ? (
                <ActivityIndicator size="small" color={colors.textOnBrand} />
              ) : (
                <>
                  <Ionicons name="map-outline" size={16} color={colors.textOnBrand} />
                  <Text style={styles.mapActionText}>View in Map</Text>
                </>
              )}
            </Pressable>

            <Pressable
              style={[
                styles.deliveryActionBtn,
                styles.copyActionBtn,
                !deliveryDisplay.copyableAddressText && styles.disabled,
              ]}
              disabled={!deliveryDisplay.copyableAddressText}
              onPress={() => {
                void handleCopyDeliveryText(
                  deliveryDisplay.copyableAddressText,
                  "address",
                  `Delivery Address (#${order.orderNumber})`,
                );
              }}
            >
              <Ionicons name="copy-outline" size={15} color={colors.textOnYellow} />
              <Text style={styles.copyActionText}>
                {copyFeedback === "address" ? "Address Ready" : "Copy Address"}
              </Text>
            </Pressable>

            <Pressable
              style={[
                styles.deliveryActionBtn,
                styles.copyActionBtn,
                !deliveryCoords && styles.disabled,
              ]}
              disabled={!deliveryCoords}
              onPress={() => {
                void handleCopyDeliveryText(
                  deliveryCoords?.pairText ?? null,
                  "coords",
                  `Pin Coordinates (#${order.orderNumber})`,
                );
              }}
            >
              <Ionicons name="locate-outline" size={15} color={colors.textOnYellow} />
              <Text style={styles.copyActionText}>
                {copyFeedback === "coords" ? "Coords Ready" : "Copy Coordinates"}
              </Text>
            </Pressable>
          </View>

          {!mapsTarget ? (
            <Text style={styles.metaLine}>
              Map navigation is disabled because neither coordinates nor a usable address are
              available.
            </Text>
          ) : null}
        </View>

        {/* Manual Delivery Dispatch */}
        {order.status === "CONFIRMED" ||
        order.status === "PREPARING" ||
        order.status === "READY" ||
        order.manualDispatch?.booked ? (
          <View style={styles.card}>
            <View style={styles.dispatchHeader}>
              <Text style={styles.sectionTitle}>Manual Delivery Dispatch</Text>
              {order.status === "CONFIRMED" ||
              order.status === "PREPARING" ||
              order.status === "READY" ? (
                <Pressable
                  style={[styles.dispatchEditChip, mutating && styles.disabled]}
                  disabled={mutating}
                  onPress={() => setShowDispatchModal(true)}
                >
                  <Ionicons name="create-outline" size={14} color={colors.textOnYellow} />
                  <Text style={styles.dispatchEditText}>
                    {order.manualDispatch?.booked ? "Edit Dispatch" : "Record Dispatch"}
                  </Text>
                </Pressable>
              ) : null}
            </View>

            <Text style={styles.dispatchDisclaimer}>
              Manual courier tracking only (does not automatically book a rider).
            </Text>

            {order.manualDispatch?.booked ? (
              <View style={styles.paymentMeta}>
                <Text style={styles.metaLine}>
                  Status: Booked ({order.manualDispatch.partnerLabel || "External Courier"})
                </Text>
                {order.manualDispatch.trackingReference ? (
                  <Text style={styles.metaLine}>
                    Tracking Ref: {order.manualDispatch.trackingReference}
                  </Text>
                ) : null}
                {order.manualDispatch.notes ? (
                  <Text style={styles.metaLine}>Notes: {order.manualDispatch.notes}</Text>
                ) : null}
                {order.manualDispatch.updatedAt ? (
                  <Text style={styles.metaLine}>
                    Updated: {formatLocalDate(order.manualDispatch.updatedAt)} ·{" "}
                    {formatLocalTime(order.manualDispatch.updatedAt)}
                  </Text>
                ) : null}
              </View>
            ) : (
              <Text style={styles.metaLine}>No manual courier dispatch recorded yet.</Text>
            )}
          </View>
        ) : null}

        {/* Order Timeline */}
        {timelineEntries.length > 0 ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Order Timeline</Text>
            {timelineEntries.map((entry) => (
              <View key={entry.label} style={styles.priceRow}>
                <Text style={styles.priceLabel}>{entry.label}</Text>
                <Text style={styles.priceValue}>
                  {formatLocalDate(entry.value)} · {formatLocalTime(entry.value)}
                </Text>
              </View>
            ))}
          </View>
        ) : null}

        {/* Archive / Restore Record */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Record Archive</Text>
          {order.isArchived ? (
            <>
              <Text style={styles.metaLine}>
                This order is archived
                {order.archivedByName ? ` by ${order.archivedByName}` : ""}
                {order.archivedAt
                  ? ` on ${formatLocalDate(order.archivedAt)} at ${formatLocalTime(order.archivedAt)}`
                  : ""}
                . Financial and audit history remain intact.
              </Text>
              <Pressable
                style={[styles.btn, styles.secondaryBtn, mutating && styles.disabled]}
                disabled={mutating}
                onPress={confirmRestore}
              >
                {isRestoring ? (
                  <ActivityIndicator size="small" color={colors.textOnYellow} />
                ) : (
                  <Text style={styles.secondaryBtnText}>Restore Order</Text>
                )}
              </Pressable>
            </>
          ) : (
            <>
              <Text style={styles.metaLine}>
                Soft-archive removes this order from active lists without deleting payment or audit
                records.
              </Text>
              <Pressable
                style={[styles.btn, styles.rejectBtn, mutating && styles.disabled]}
                disabled={mutating}
                onPress={confirmArchive}
              >
                {isArchiving ? (
                  <ActivityIndicator size="small" color={colors.error} />
                ) : (
                  <Text style={styles.rejectBtnText}>Archive Order</Text>
                )}
              </Pressable>
            </>
          )}
        </View>
      </ScrollView>

      <RejectOrderModal
        visible={showRejectModal}
        orderNumber={order.orderNumber}
        submitting={isTransitioning}
        onCancel={() => setShowRejectModal(false)}
        onConfirm={async (reason) => {
          try {
            await transitionOrder({
              idOrNumber: order.orderNumber,
              status: "REJECTED",
              reason,
            });
            setShowRejectModal(false);
          } catch {
            // Alert already shown by useOrderMutations
          }
        }}
      />

      <ExtendPrepModal
        visible={showExtendModal}
        orderNumber={order.orderNumber}
        currentExtensionMinutes={order.prepExtensionMinutes}
        submitting={isExtendingPrep}
        onCancel={() => setShowExtendModal(false)}
        onConfirm={async (addMinutes) => {
          try {
            await extendPrepTime({
              idOrNumber: order.orderNumber,
              addMinutes,
            });
            setShowExtendModal(false);
          } catch {
            // Alert already shown by useOrderMutations
          }
        }}
      />

      <CancelOrderModal
        visible={showCancelModal}
        orderNumber={order.orderNumber}
        submitting={isCancelling}
        onClose={() => setShowCancelModal(false)}
        onConfirm={async (reason) => {
          try {
            await cancelOrder({
              idOrNumber: order.orderNumber,
              reason,
            });
            setShowCancelModal(false);
          } catch {
            // Alert already shown by useOrderMutations
          }
        }}
      />

      <ManualDeliveryModal
        visible={showDispatchModal}
        orderNumber={order.orderNumber}
        initialDispatch={order.manualDispatch}
        submitting={isUpdatingDelivery}
        onClose={() => setShowDispatchModal(false)}
        onSubmit={async (payload) => {
          try {
            await updateManualDelivery({
              idOrNumber: order.orderNumber,
              payload,
            });
            setShowDispatchModal(false);
          } catch {
            // Alert already shown by useOrderMutations
          }
        }}
      />
    </>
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
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  headerTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: spacing.sm,
  },
  orderNumber: {
    ...typography.titleLg,
    color: colors.textPrimary,
  },
  placedText: {
    ...typography.caption,
    color: colors.textMuted,
  },
  totalHero: {
    ...typography.titleLg,
    fontWeight: "800",
    color: colors.brandRed,
  },
  badgesRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs,
  },
  badge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  badgeText: {
    ...typography.caption,
    fontWeight: "700",
  },
  sectionTitle: {
    ...typography.titleSm,
    color: colors.textPrimary,
    marginBottom: 2,
  },
  actionsRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  btn: {
    flex: 1,
    paddingVertical: spacing.md,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtn: {
    backgroundColor: colors.brandRed,
  },
  successBtn: {
    backgroundColor: colors.success,
  },
  secondaryBtn: {
    backgroundColor: colors.brandYellowSoft,
    borderWidth: 1,
    borderColor: colors.brandYellow,
  },
  rejectBtn: {
    backgroundColor: colors.errorSoft,
    borderWidth: 1,
    borderColor: colors.error,
  },
  primaryBtnText: {
    ...typography.label,
    color: colors.textOnBrand,
  },
  secondaryBtnText: {
    ...typography.label,
    color: colors.textOnYellow,
  },
  rejectBtnText: {
    ...typography.label,
    color: colors.error,
  },
  disabled: {
    opacity: 0.6,
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  infoText: {
    ...typography.body,
    color: colors.textPrimary,
  },
  itemRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  itemCopy: {
    flex: 1,
    gap: 2,
  },
  itemName: {
    ...typography.body,
    fontWeight: "600",
    color: colors.textPrimary,
  },
  itemMeta: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  itemNote: {
    ...typography.caption,
    color: colors.warning,
    fontStyle: "italic",
  },
  itemPrice: {
    ...typography.body,
    fontWeight: "700",
    color: colors.textPrimary,
  },
  notesBox: {
    backgroundColor: colors.brandYellowSoft,
    borderRadius: radii.md,
    padding: spacing.sm,
    gap: 2,
  },
  notesLabel: {
    ...typography.caption,
    fontWeight: "700",
    color: colors.textOnYellow,
  },
  notesText: {
    ...typography.bodySm,
    color: colors.textPrimary,
  },
  priceRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  priceLabel: {
    ...typography.bodySm,
    color: colors.textSecondary,
  },
  priceValue: {
    ...typography.bodySm,
    fontWeight: "600",
    color: colors.textPrimary,
  },
  totalRow: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
    marginTop: spacing.xs,
  },
  totalLabel: {
    ...typography.titleSm,
    color: colors.textPrimary,
  },
  totalValue: {
    ...typography.titleSm,
    fontWeight: "800",
    color: colors.brandRed,
  },
  paymentMeta: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
    gap: 3,
  },
  addressText: {
    ...typography.body,
    color: colors.textPrimary,
    lineHeight: 22,
  },
  metaLine: {
    ...typography.caption,
    color: colors.textSecondary,
    lineHeight: 18,
  },
  coordsBox: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: 2,
  },
  coordLine: {
    ...typography.caption,
    color: colors.textPrimary,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  deliveryActionsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  deliveryActionBtn: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
  },
  mapActionBtn: {
    backgroundColor: colors.brandRed,
  },
  mapActionText: {
    ...typography.caption,
    fontWeight: "700",
    color: colors.textOnBrand,
  },
  copyActionBtn: {
    backgroundColor: colors.brandYellowSoft,
    borderWidth: 1,
    borderColor: colors.brandYellow,
  },
  copyActionText: {
    ...typography.caption,
    fontWeight: "700",
    color: colors.textOnYellow,
  },
  dispatchHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  dispatchEditChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
    backgroundColor: colors.brandYellowSoft,
    borderWidth: 1,
    borderColor: colors.brandYellow,
  },
  dispatchEditText: {
    ...typography.caption,
    fontWeight: "700",
    color: colors.textOnYellow,
  },
  dispatchDisclaimer: {
    ...typography.caption,
    color: colors.textMuted,
    fontStyle: "italic",
  },
});
