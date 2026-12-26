import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { useOrdersRealtimeSync } from "@/hooks/useOrdersRealtimeSync";
import { colors } from "@/theme";

export default function TabsLayout() {
  useOrdersRealtimeSync();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.brandRed,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          height: 62,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: "600",
        },
      }}
    >
      <Tabs.Screen
        name="dashboard"
        options={{
          title: "Dashboard",
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="grid-outline"
              size={size}
              color={typeof color === "string" ? color : colors.textMuted}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="new-orders"
        options={{
          title: "New Orders",
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="flash-outline"
              size={size}
              color={typeof color === "string" ? color : colors.textMuted}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="kitchen"
        options={{
          title: "Kitchen",
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="flame-outline"
              size={size}
              color={typeof color === "string" ? color : colors.textMuted}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: "History",
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="time-outline"
              size={size}
              color={typeof color === "string" ? color : colors.textMuted}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: "Settings",
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="settings-outline"
              size={size}
              color={typeof color === "string" ? color : colors.textMuted}
            />
          ),
        }}
      />
    </Tabs>
  );
}
