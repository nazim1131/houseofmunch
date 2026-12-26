import { QueryClientProvider } from "@tanstack/react-query";
import * as Notifications from "expo-notifications";
import { Stack, usePathname, useRouter, useSegments, type Href } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef, useState } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ErrorState, LoadingState } from "@/components/ui";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { dashboardKeys } from "@/services/dashboard-api";
import { notificationsKeys } from "@/services/notifications-api";
import { ordersKeys } from "@/services/orders-api";
import {
  configureAndroidNotificationChannel,
  configureForegroundNotificationHandler,
} from "@/services/push-service";
import { queryClient } from "@/services/query-client";
import { colors } from "@/theme";
import {
  createNotificationTapDeduplicator,
  extractOrderNavigationTarget,
  shouldPushOrderRoute,
  type OrderNavigationTarget,
} from "@/utils/push-notifications";

function AuthGatedNavigator() {
  const { status, offlineMessage, restoreSession } = useAuth();
  const segments = useSegments();
  const pathname = usePathname();
  const router = useRouter();
  const [navSignal, setNavSignal] = useState(0);
  const pendingOrderNavRef = useRef<OrderNavigationTarget | null>(null);
  const tapDeduplicatorRef = useRef(createNotificationTapDeduplicator(5_000));

  useEffect(() => {
    void configureAndroidNotificationChannel();
    configureForegroundNotificationHandler(() => {
      void queryClient.invalidateQueries({ queryKey: ordersKeys.all });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      void queryClient.invalidateQueries({ queryKey: notificationsKeys.all });
    });

    const handleNotificationResponse = (response: Notifications.NotificationResponse | null) => {
      if (!response) return;
      const responseId = response.notification.request.identifier;
      if (!tapDeduplicatorRef.current.shouldNavigate(responseId)) {
        return;
      }
      const data = (response.notification.request.content.data ?? {}) as Record<string, unknown>;
      const target = extractOrderNavigationTarget(data);
      if (target) {
        pendingOrderNavRef.current = target;
        setNavSignal((n) => n + 1);
      }
    };

    void Notifications.getLastNotificationResponseAsync().then(handleNotificationResponse);
    const subscription = Notifications.addNotificationResponseReceivedListener(
      handleNotificationResponse,
    );

    return () => {
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (status === "restoring" || status === "offline") return;
    const inLoginScreen = segments[0] === "login";

    if (status === "unauthenticated" && !inLoginScreen) {
      router.replace("/login");
    } else if (status === "authenticated") {
      const nav = pendingOrderNavRef.current;
      if (nav) {
        pendingOrderNavRef.current = null;

        void queryClient.invalidateQueries({ queryKey: ordersKeys.detail(nav.orderKey) });
        void queryClient.invalidateQueries({ queryKey: ordersKeys.all });
        void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });

        if (inLoginScreen) {
          router.replace("/(tabs)/dashboard");
        }
        if (shouldPushOrderRoute(pathname, nav.route)) {
          router.push(nav.route as Href);
        }
      } else if (inLoginScreen) {
        router.replace("/(tabs)/dashboard");
      }
    }
  }, [status, segments, pathname, router, navSignal]);

  if (status === "restoring") {
    return <LoadingState message="Verifying owner session..." />;
  }

  if (status === "offline") {
    return (
      <ErrorState
        title="Server Unreachable"
        message={
          offlineMessage ||
          "Unable to reach the House of Munch server. Your session is preserved — check your connection and retry."
        }
        onRetry={() => {
          void restoreSession();
        }}
        retryLabel="Retry Connection"
      />
    );
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="login" options={{ headerShown: false }} />
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen
        name="orders/[orderId]"
        options={{
          headerShown: true,
          title: "Order Details",
          headerStyle: { backgroundColor: colors.brandRed },
          headerTintColor: colors.textOnBrand,
        }}
      />
      <Stack.Screen
        name="preparing"
        options={{
          headerShown: true,
          title: "Preparing Orders",
          headerStyle: { backgroundColor: colors.brandRed },
          headerTintColor: colors.textOnBrand,
        }}
      />
      <Stack.Screen
        name="ready"
        options={{
          headerShown: true,
          title: "Ready Orders",
          headerStyle: { backgroundColor: colors.brandRed },
          headerTintColor: colors.textOnBrand,
        }}
      />
      <Stack.Screen
        name="completed"
        options={{
          headerShown: true,
          title: "Completed Orders",
          headerStyle: { backgroundColor: colors.brandRed },
          headerTintColor: colors.textOnBrand,
        }}
      />
      <Stack.Screen
        name="notifications"
        options={{
          headerShown: true,
          title: "Notifications",
          headerStyle: { backgroundColor: colors.brandRed },
          headerTintColor: colors.textOnBrand,
        }}
      />
      <Stack.Screen
        name="products"
        options={{
          headerShown: true,
          title: "Product Availability",
          headerStyle: { backgroundColor: colors.brandRed },
          headerTintColor: colors.textOnBrand,
        }}
      />
      <Stack.Screen
        name="owner-profile"
        options={{
          headerShown: true,
          title: "Owner Profile",
          headerStyle: { backgroundColor: colors.brandRed },
          headerTintColor: colors.textOnBrand,
        }}
      />
      <Stack.Screen
        name="change-password"
        options={{
          headerShown: true,
          title: "Change Password",
          headerStyle: { backgroundColor: colors.brandRed },
          headerTintColor: colors.textOnBrand,
        }}
      />
      <Stack.Screen
        name="reports"
        options={{
          headerShown: true,
          title: "Business Reports",
          headerStyle: { backgroundColor: colors.brandRed },
          headerTintColor: colors.textOnBrand,
        }}
      />
      <Stack.Screen
        name="customer-insights"
        options={{
          headerShown: true,
          title: "Customer Insights",
          headerStyle: { backgroundColor: colors.brandRed },
          headerTintColor: colors.textOnBrand,
        }}
      />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <StatusBar style="dark" />
          <AuthGatedNavigator />
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
