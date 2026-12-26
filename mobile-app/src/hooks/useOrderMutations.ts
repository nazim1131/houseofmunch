import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Alert } from "react-native";
import { ApiError } from "@/services/api-client";
import { dashboardKeys } from "@/services/dashboard-api";
import { ordersApi, ordersKeys } from "@/services/orders-api";
import type { OrderLifecycleStatus, UpdateManualDeliveryPayload } from "@/types/api";

export function formatOrderMutationError(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    if (error.status === 409) {
      return error.message || "This order was updated in another session. Refreshing latest status.";
    }
    if (error.isForbidden) {
      return "Your session is active, but you are not authorized to perform this order action.";
    }
    return error.message || fallback;
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export function useOrderMutations() {
  const queryClient = useQueryClient();

  const syncAfterMutation = async (orderNumber?: string) => {
    const tasks: Promise<unknown>[] = [
      queryClient.invalidateQueries({ queryKey: ordersKeys.all }),
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all }),
    ];
    if (orderNumber) {
      tasks.push(queryClient.invalidateQueries({ queryKey: ordersKeys.detail(orderNumber) }));
    }
    await Promise.all(tasks);
  };

  const transitionMutation = useMutation({
    mutationFn: async (vars: {
      idOrNumber: string;
      status: OrderLifecycleStatus;
      reason?: string;
      note?: string;
    }) => {
      return ordersApi.updateOrderStatus(vars.idOrNumber, {
        status: vars.status,
        ...(vars.reason ? { reason: vars.reason } : {}),
        ...(vars.note ? { note: vars.note } : {}),
      });
    },
    onSuccess: async (updated) => {
      await syncAfterMutation(updated.orderNumber);
    },
    onError: async (error, vars) => {
      if (error instanceof ApiError && error.status === 409) {
        await syncAfterMutation(vars.idOrNumber);
      }
      Alert.alert("Order Update Failed", formatOrderMutationError(error, "Could not update order."));
    },
  });

  const extendPrepMutation = useMutation({
    mutationFn: async (vars: { idOrNumber: string; addMinutes: number }) => {
      return ordersApi.extendPrepTime(vars.idOrNumber, vars.addMinutes);
    },
    onSuccess: async (updated) => {
      await syncAfterMutation(updated.orderNumber);
    },
    onError: async (error, vars) => {
      if (error instanceof ApiError && error.status === 409) {
        await syncAfterMutation(vars.idOrNumber);
      }
      Alert.alert(
        "Prep Extension Failed",
        formatOrderMutationError(error, "Could not extend preparation time."),
      );
    },
  });

  const cancelMutation = useMutation({
    mutationFn: async (vars: { idOrNumber: string; reason: string }) => {
      return ordersApi.cancelOrder(vars.idOrNumber, vars.reason);
    },
    onSuccess: async (updated) => {
      await syncAfterMutation(updated.orderNumber);
    },
    onError: async (error, vars) => {
      if (error instanceof ApiError && error.status === 409) {
        await syncAfterMutation(vars.idOrNumber);
      }
      Alert.alert(
        "Cancellation Failed",
        formatOrderMutationError(error, "Could not cancel this order."),
      );
    },
  });

  const manualDeliveryMutation = useMutation({
    mutationFn: async (vars: {
      idOrNumber: string;
      payload: UpdateManualDeliveryPayload;
    }) => {
      return ordersApi.updateManualDelivery(vars.idOrNumber, vars.payload);
    },
    onSuccess: async (updated) => {
      await syncAfterMutation(updated.orderNumber);
    },
    onError: async (error, vars) => {
      if (error instanceof ApiError && error.status === 409) {
        await syncAfterMutation(vars.idOrNumber);
      }
      Alert.alert(
        "Delivery Update Failed",
        formatOrderMutationError(error, "Could not save delivery dispatch details."),
      );
    },
  });

  const archiveMutation = useMutation({
    mutationFn: async (vars: { orderMongoId: string; orderNumber?: string }) => {
      return ordersApi.archiveOrder(vars.orderMongoId);
    },
    onSuccess: async (result, vars) => {
      await syncAfterMutation(result.order?.orderNumber ?? vars.orderNumber);
    },
    onError: async (error, vars) => {
      if (error instanceof ApiError && error.status === 409) {
        await syncAfterMutation(vars.orderNumber);
      }
      Alert.alert(
        "Archive Failed",
        formatOrderMutationError(error, "Could not archive this order."),
      );
    },
  });

  const restoreMutation = useMutation({
    mutationFn: async (vars: { orderMongoId: string; orderNumber?: string }) => {
      return ordersApi.restoreOrder(vars.orderMongoId);
    },
    onSuccess: async (result, vars) => {
      await syncAfterMutation(result.order?.orderNumber ?? vars.orderNumber);
    },
    onError: async (error, vars) => {
      if (error instanceof ApiError && error.status === 409) {
        await syncAfterMutation(vars.orderNumber);
      }
      Alert.alert(
        "Restore Failed",
        formatOrderMutationError(error, "Could not restore this order."),
      );
    },
  });

  const activeOrderId =
    transitionMutation.isPending
      ? (transitionMutation.variables?.idOrNumber ?? null)
      : extendPrepMutation.isPending
        ? (extendPrepMutation.variables?.idOrNumber ?? null)
        : cancelMutation.isPending
          ? (cancelMutation.variables?.idOrNumber ?? null)
          : manualDeliveryMutation.isPending
            ? (manualDeliveryMutation.variables?.idOrNumber ?? null)
            : archiveMutation.isPending
              ? (archiveMutation.variables?.orderNumber ??
                archiveMutation.variables?.orderMongoId ??
                null)
              : restoreMutation.isPending
                ? (restoreMutation.variables?.orderNumber ??
                  restoreMutation.variables?.orderMongoId ??
                  null)
                : null;

  return {
    transitionOrder: transitionMutation.mutateAsync,
    extendPrepTime: extendPrepMutation.mutateAsync,
    cancelOrder: cancelMutation.mutateAsync,
    updateManualDelivery: manualDeliveryMutation.mutateAsync,
    archiveOrder: archiveMutation.mutateAsync,
    restoreOrder: restoreMutation.mutateAsync,
    isTransitioning: transitionMutation.isPending,
    isExtendingPrep: extendPrepMutation.isPending,
    isCancelling: cancelMutation.isPending,
    isUpdatingDelivery: manualDeliveryMutation.isPending,
    isArchiving: archiveMutation.isPending,
    isRestoring: restoreMutation.isPending,
    activeOrderId,
  };
}
