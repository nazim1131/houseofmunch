import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/services/api-client";
import { dashboardKeys } from "@/services/dashboard-api";
import { settingsApi, settingsKeys } from "@/services/settings-api";
import type { UpdateStoreSettingsPayload } from "@/types/api";

export function useStoreSettings() {
  const { status } = useAuth();
  const queryClient = useQueryClient();

  const settingsQuery = useQuery({
    queryKey: settingsKeys.store(),
    queryFn: () => settingsApi.getSettings(),
    enabled: status === "authenticated",
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });

  const updateMutation = useMutation({
    mutationFn: (payload: UpdateStoreSettingsPayload) => settingsApi.updateSettings(payload),
    onSuccess: async (updated) => {
      queryClient.setQueryData(settingsKeys.store(), updated);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: settingsKeys.all }),
        queryClient.invalidateQueries({ queryKey: dashboardKeys.all }),
      ]);
    },
  });

  const error = settingsQuery.error ?? updateMutation.error ?? null;
  const errorMessage =
    error instanceof ApiError
      ? error.message
      : error instanceof Error
        ? error.message
        : null;

  return {
    settings: settingsQuery.data,
    isLoading: settingsQuery.isLoading,
    isUpdating: updateMutation.isPending,
    errorMessage,
    lastUpdatedSuccess: updateMutation.isSuccess,
    refetch: settingsQuery.refetch,
    updateSettings: updateMutation.mutateAsync,
    setStoreOpen: (nextStoreOpen: boolean) =>
      updateMutation.mutateAsync({ storeOpen: nextStoreOpen }),
  };
}
