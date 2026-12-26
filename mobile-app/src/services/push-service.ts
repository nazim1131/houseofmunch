import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { AndroidImportance, AndroidNotificationVisibility } from "expo-notifications";
import { Platform } from "react-native";
import { notificationsApi } from "@/services/notifications-api";
import { createAlertDeduplicator } from "@/utils/push-notifications";

export const NEW_ORDERS_CHANNEL_ID = "new-orders-urgent-v2";

/**
 * Shared foreground deduplicator between Socket.IO (`order:confirmed` / `admin:order_incoming`)
 * and foreground FCM notifications so the Owner never gets double banners/sounds.
 */
export const foregroundOrderAlertDeduplicator = createAlertDeduplicator(30_000);

let lastRegisteredToken: string | null = null;
let registrationInFlight: Promise<string | null> | null = null;
let tokenRefreshSubscription: Notifications.Subscription | null = null;

export async function configureAndroidNotificationChannel(): Promise<void> {
  if (Platform.OS !== "android") return;

  await Notifications.setNotificationChannelAsync(NEW_ORDERS_CHANNEL_ID, {
    name: "New Order Alerts",
    description: "High-priority alerts for newly paid customer orders",
    importance: AndroidImportance.MAX,
    sound: "notificationtone.mp3",
    vibrationPattern: [0, 350, 150, 350],
    enableVibrate: true,
    lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
    bypassDnd: true,
  });
}

export function configureForegroundNotificationHandler(
  onForegroundOrderNotification?: (data: Record<string, unknown>) => void,
): void {
  Notifications.setNotificationHandler({
    handleNotification: async (notification) => {
      const data = (notification.request.content.data ?? {}) as Record<string, unknown>;
      onForegroundOrderNotification?.(data);

      const orderKey =
        typeof data.orderNumber === "string"
          ? data.orderNumber
          : typeof data.orderId === "string"
            ? data.orderId
            : null;

      const shouldShow = foregroundOrderAlertDeduplicator.claimAlert(orderKey);

      return {
        shouldShowBanner: shouldShow,
        shouldShowList: shouldShow,
        shouldPlaySound: shouldShow,
        shouldSetBadge: false,
      };
    },
  });
}

async function ensurePushPermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const requested = await Notifications.requestPermissionsAsync();
  return requested.granted;
}

async function registerTokenWithBackend(token: string): Promise<string | null> {
  const trimmed = token.trim();
  if (!trimmed) return null;
  if (lastRegisteredToken === trimmed) {
    return trimmed;
  }

  const appVersion = Constants.expoConfig?.version ?? "1.0.0";
  const deviceName = Device.modelName ?? Device.deviceName ?? undefined;
  const deviceId = Device.osBuildId ?? undefined;

  await notificationsApi.registerPushToken({
    token: trimmed,
    platform: "android",
    ...(deviceId ? { deviceId } : {}),
    ...(deviceName ? { deviceName } : {}),
    appVersion,
  });

  lastRegisteredToken = trimmed;
  return trimmed;
}

export async function syncDevicePushTokenOnAuth(): Promise<string | null> {
  if (Platform.OS !== "android") return null;
  if (registrationInFlight) return registrationInFlight;

  registrationInFlight = (async () => {
    try {
      await configureAndroidNotificationChannel();

      const permitted = await ensurePushPermission();
      if (!permitted) {
        return null;
      }

      // Native FCM registration token (never Expo Push Token)
      const deviceToken = await Notifications.getDevicePushTokenAsync();
      const rawToken = typeof deviceToken.data === "string" ? deviceToken.data : "";
      if (!rawToken) return null;

      const registered = await registerTokenWithBackend(rawToken);

      if (!tokenRefreshSubscription) {
        tokenRefreshSubscription = Notifications.addPushTokenListener((next) => {
          const rotated = typeof next.data === "string" ? next.data : "";
          if (rotated && rotated !== lastRegisteredToken) {
            void registerTokenWithBackend(rotated).catch(() => undefined);
          }
        });
      }

      return registered;
    } catch {
      return null;
    } finally {
      registrationInFlight = null;
    }
  })();

  return registrationInFlight;
}

export async function unregisterDevicePushTokenOnLogout(): Promise<void> {
  if (tokenRefreshSubscription) {
    tokenRefreshSubscription.remove();
    tokenRefreshSubscription = null;
  }

  const tokenToRemove = lastRegisteredToken;
  lastRegisteredToken = null;
  if (!tokenToRemove) return;

  try {
    await notificationsApi.removePushToken(tokenToRemove);
  } catch {
    // Logout must always complete safely even if token deletion fails.
  }
}

export function getLastRegisteredPushToken(): string | null {
  return lastRegisteredToken;
}
