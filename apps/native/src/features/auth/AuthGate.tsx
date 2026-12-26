import { StatusBar } from "expo-status-bar";
import { ActivityIndicator, View } from "react-native";

import { LoginScreen } from "@/features/auth/LoginScreen";
import { PinSetupScreen, UnlockScreen } from "@/features/auth/PinScreens";
import { useAuth } from "@/features/auth/useAuth";
import { theme } from "@/lib/theme";

export const AuthGate = ({ children }: { children: React.ReactNode }) => {
  const { stage } = useAuth();
  if (stage === "loading") {
    return (
      <View className="flex-1 items-center justify-center bg-[#f4edde]">
        <StatusBar style="dark" />
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }
  if (stage === "login")
    return (
      <>
        <StatusBar style="light" />
        <LoginScreen />
      </>
    );
  if (stage === "pin-setup")
    return (
      <>
        <StatusBar style="dark" />
        <PinSetupScreen />
      </>
    );
  if (stage === "locked")
    return (
      <>
        <StatusBar style="dark" />
        <UnlockScreen />
      </>
    );
  return (
    <>
      <StatusBar style="light" />
      {children}
    </>
  );
};
