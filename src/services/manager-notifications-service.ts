import { managerNotifications } from "@/mocks/manager-notifications";
import { shouldUseBackendApi } from "@/services/api";

export const managerNotificationsService = {
  list: () =>
    shouldUseBackendApi() ? [] : managerNotifications.map((notification) => ({ ...notification })),
};
