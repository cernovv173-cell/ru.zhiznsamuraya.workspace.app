import { Eye, EyeOff, LockKeyhole, ShieldCheck } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { useAuth } from "@/features/auth/useAuth";
import { getApiBaseUrl } from "@/lib/api";
import { theme } from "@/lib/theme";

export const LoginScreen = () => {
  const { login, error, clearError } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const onLogin = async () => {
    if (!username.trim() || !password) {
      setLocalError("Введите логин и пароль администратора.");
      return;
    }
    setLocalError(null);
    clearError();
    setBusy(true);
    try {
      await login(username, password);
    } catch {
      // AuthProvider owns the human-readable server error.
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-[#202d37]">
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, justifyContent: "center" }}
          keyboardShouldPersistTaps="handled"
        >
          <View className="mx-auto w-full max-w-xl px-6 py-10">
            <View className="absolute -left-28 -top-24 h-72 w-72 rounded-full border border-white/10" />
            <View className="absolute -bottom-28 -right-20 h-80 w-80 rounded-full border border-white/10" />
            <View className="mb-8 flex-row items-center gap-4">
              <View className="h-14 w-14 items-center justify-center rounded-full border border-[#b88a4b] bg-[#a84235] shadow-lg">
                <View className="absolute inset-1.5 rounded-full border border-white/45" />
                <Text className="text-2xl font-semibold text-[#fffaf2]">武</Text>
              </View>
              <View className="flex-1">
                <Text className="text-xs font-bold tracking-[3px] text-[#b88a4b]">
                  РАБОЧАЯ ЗОНА
                </Text>
                <Text className="mt-1 text-2xl font-semibold tracking-tight text-[#fffaf2]">
                  Жизнь самурая
                </Text>
              </View>
            </View>

            <View className="rounded-[26px] border border-[#ded7ca] border-t-4 border-t-[#a84235] bg-[#fffcf6] p-6 shadow-2xl sm:p-8">
              <View className="mb-6 flex-row items-center gap-3">
                <View className="h-11 w-11 items-center justify-center rounded-2xl bg-[#f2e8db]">
                  <LockKeyhole size={20} color={theme.colors.primary} />
                </View>
                <View className="flex-1">
                  <Text className="text-xl font-semibold text-[#222a31]">Войти в приложение</Text>
                  <Text className="mt-1 text-sm text-[#686d70]">Те же данные, что и для сайта</Text>
                </View>
              </View>

              <Text className="mb-2 text-sm font-medium text-[#2d3339]">Логин администратора</Text>
              <Input
                autoCapitalize="none"
                autoComplete="username"
                autoCorrect={false}
                className="mb-4 h-12 rounded-xl border-[#d8d0c2] bg-white px-4 text-base"
                editable={!busy}
                onChangeText={setUsername}
                onSubmitEditing={onLogin}
                placeholder="Ваш логин"
                returnKeyType="next"
                textContentType="username"
                value={username}
              />

              <Text className="mb-2 text-sm font-medium text-[#2d3339]">Пароль</Text>
              <View className="relative mb-4 justify-center">
                <Input
                  autoCapitalize="none"
                  autoComplete="current-password"
                  autoCorrect={false}
                  className="h-12 rounded-xl border-[#d8d0c2] bg-white px-4 pr-12 text-base"
                  editable={!busy}
                  onChangeText={setPassword}
                  onSubmitEditing={onLogin}
                  placeholder="Пароль"
                  returnKeyType="go"
                  secureTextEntry={!showPassword}
                  textContentType="password"
                  value={password}
                />
                <Button
                  accessibilityLabel={showPassword ? "Скрыть пароль" : "Показать пароль"}
                  className="absolute right-1 h-10 w-10 items-center justify-center rounded-lg bg-transparent"
                  onPress={() => setShowPassword((current) => !current)}
                  variant="ghost"
                >
                  {showPassword ? (
                    <EyeOff size={18} color={theme.colors.muted} />
                  ) : (
                    <Eye size={18} color={theme.colors.muted} />
                  )}
                </Button>
              </View>

              {(localError || error) && (
                <View className="mb-4 rounded-xl border border-[#e4beb5] bg-[#f4e7df] px-3 py-2.5">
                  <Text className="text-sm leading-5 text-[#8e322b]">{localError || error}</Text>
                </View>
              )}

              <Button className="h-12 rounded-xl bg-[#a84235]" disabled={busy} onPress={onLogin}>
                {busy ? (
                  <ActivityIndicator color={theme.colors.onPrimary} />
                ) : (
                  <Text className="font-semibold text-[#fffaf2]">Войти в рабочую зону</Text>
                )}
              </Button>

              <View className="mt-5 flex-row items-start gap-2 rounded-xl bg-[#efe9de] p-3">
                <ShieldCheck size={17} color={theme.colors.success} />
                <Text className="flex-1 text-xs leading-5 text-[#65696a]">
                  Пароль проверяется сервером и не сохраняется в приложении. После входа сессия
                  хранится на устройстве защищённо.
                </Text>
              </View>
            </View>

            <Text className="mt-5 text-center text-xs leading-5 text-[#c7c4b7]">
              Синхронизация с сайтом идёт через интернет.{"\n"}
              {getApiBaseUrl().replace(/^https?:\/\//u, "")}
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};
