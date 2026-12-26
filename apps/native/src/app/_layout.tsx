import { PortalHost } from "@rn-primitives/portal";
import { QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { AppToaster } from "@/components/ui/app-toaster";
import { AuthGate } from "@/features/auth/AuthGate";
import { AuthProvider } from "@/features/auth/AuthProvider";
import { ReminderSync } from "@/features/notifications/ReminderSync";
import "@/features/notifications/notificationHandler";
import { queryClient } from "@/lib/queryClient";

import "../index.css";

const RootLayout = () => (
  <GestureHandlerRootView style={{ flex: 1 }}>
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <ReminderSync />
          <AuthGate>
            <Stack screenOptions={{ headerShown: false }} />
          </AuthGate>
          <PortalHost />
          <AppToaster />
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  </GestureHandlerRootView>
);

export default RootLayout;
