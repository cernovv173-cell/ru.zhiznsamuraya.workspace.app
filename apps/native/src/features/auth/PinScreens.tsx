import { Fingerprint, LockKeyhole, ShieldCheck } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { useAuth } from "@/features/auth/useAuth";
import { theme } from "@/lib/theme";

const PinCodeField = ({
  value,
  onChangeText,
  label,
  editable = true,
}: {
  value: string;
  onChangeText: (value: string) => void;
  label: string;
  editable?: boolean;
}) => (
  <View className="mt-6">
    <Text className="mb-2 text-sm font-medium text-[#31352d]">{label}</Text>
    <Input
      autoComplete="off"
      autoCorrect={false}
      className="h-14 rounded-xl border-[#ddcfbb] bg-white px-4 text-center text-2xl tracking-[12px]"
      editable={editable}
      keyboardType="number-pad"
      maxLength={6}
      onChangeText={(text) => onChangeText(text.replace(/\D/gu, "").slice(0, 6))}
      placeholder="••••••"
      secureTextEntry
      textContentType="oneTimeCode"
      value={value}
    />
    <Text className="mt-2 text-xs leading-5 text-[#756d62]">
      Введите шесть цифр. PIN защищает приложение на этом устройстве.
    </Text>
  </View>
);

const SecurityCard = ({ children }: { children: React.ReactNode }) => (
  <SafeAreaView className="flex-1 bg-[#f4edde]">
    <KeyboardAvoidingView
      className="flex-1"
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, justifyContent: "center" }}
        keyboardShouldPersistTaps="handled"
      >
        <View className="mx-auto w-full max-w-lg px-6 py-10">
          <View className="mb-8 items-center">
            <View className="mb-4 h-14 w-14 items-center justify-center rounded-xl border border-[#c8a66b] bg-[#a6332b]">
              <View className="absolute inset-1.5 rounded-lg border border-white/45" />
              <Text className="text-2xl font-semibold text-[#fff8e9]">武</Text>
            </View>
            <Text className="text-xs font-bold tracking-[3px] text-[#a6332b]">
              ЗАЩИТА ПРИЛОЖЕНИЯ
            </Text>
            <Text className="mt-2 text-2xl font-semibold text-[#252720]">Жизнь самурая</Text>
          </View>
          <View className="rounded-[26px] border border-[#e7dcc9] border-t-4 border-t-[#c8a66b] bg-[#fffaf1] p-6 shadow-lg sm:p-8">
            {children}
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>
);

export const PinSetupScreen = () => {
  const { finishPinSetup, error, clearError, username } = useAuth();
  const [step, setStep] = useState<1 | 2>(1);
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const continueSetup = async () => {
    setLocalError(null);
    if (step === 1) {
      if (first.length !== 6) {
        setLocalError("Введите все шесть цифр.");
        return;
      }
      setStep(2);
      return;
    }
    if (second.length !== 6 || first !== second) {
      setLocalError("Коды не совпали. Введите PIN ещё раз.");
      setSecond("");
      return;
    }
    setBusy(true);
    clearError();
    try {
      await finishPinSetup(first);
    } catch (cause) {
      setLocalError(cause instanceof Error ? cause.message : "Не удалось сохранить PIN.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <SecurityCard>
      <View className="mb-3 h-11 w-11 items-center justify-center rounded-2xl bg-[#f2e3d2]">
        <LockKeyhole size={20} color={theme.colors.primary} />
      </View>
      <Text className="text-xl font-semibold text-[#252720]">Создайте PIN-код</Text>
      <Text className="mt-2 text-sm leading-6 text-[#756d62]">
        {step === 1
          ? "Он будет закрывать рабочую зону, когда вы свернёте приложение."
          : "Повторите PIN, чтобы не ошибиться."}
      </Text>
      <Text className="mt-3 text-xs font-medium text-[#a6332b]">
        Аккаунт: {username ?? "администратор"}
      </Text>
      {step === 1 ? (
        <PinCodeField label="Новый PIN-код" value={first} onChangeText={setFirst} />
      ) : (
        <PinCodeField label="Повторите PIN-код" value={second} onChangeText={setSecond} />
      )}
      {(localError || error) && (
        <Text className="mt-3 text-sm leading-5 text-[#95332c]">{localError || error}</Text>
      )}
      <Button className="mt-5 h-12 rounded-xl bg-[#a6332b]" disabled={busy} onPress={continueSetup}>
        {busy ? (
          <ActivityIndicator color={theme.colors.onPrimary} />
        ) : (
          <Text className="font-semibold text-[#fff8e9]">
            {step === 1 ? "Продолжить" : "Сохранить PIN"}
          </Text>
        )}
      </Button>
      {step === 2 && (
        <Button
          className="mt-2 h-11 rounded-xl"
          onPress={() => {
            setStep(1);
            setSecond("");
            setLocalError(null);
          }}
          variant="ghost"
        >
          <Text className="text-[#756d62]">Назад</Text>
        </Button>
      )}
    </SecurityCard>
  );
};

export const UnlockScreen = () => {
  const {
    username,
    biometricAvailable,
    biometricEnabled,
    unlockWithPin,
    unlockWithBiometrics,
    signOut,
    error,
    clearError,
  } = useAuth();
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);

  const submitPin = async () => {
    if (pin.length !== 6) {
      clearError();
      return;
    }
    setBusy(true);
    clearError();
    await unlockWithPin(pin);
    setPin("");
    setBusy(false);
  };

  const submitBiometrics = async () => {
    setBusy(true);
    clearError();
    await unlockWithBiometrics();
    setBusy(false);
  };

  return (
    <SecurityCard>
      <View className="mb-3 h-11 w-11 items-center justify-center rounded-2xl bg-[#f2e3d2]">
        <ShieldCheck size={20} color={theme.colors.primary} />
      </View>
      <Text className="text-xl font-semibold text-[#252720]">Приложение закрыто</Text>
      <Text className="mt-2 text-sm leading-6 text-[#756d62]">
        Для защиты проектов подтвердите, что это вы.
      </Text>
      <Text className="mt-3 text-xs font-medium text-[#a6332b]">
        Аккаунт: {username ?? "администратор"}
      </Text>
      <PinCodeField
        label="Введите ваш PIN-код"
        value={pin}
        onChangeText={setPin}
        editable={!busy}
      />
      {error && <Text className="mt-3 text-sm leading-5 text-[#95332c]">{error}</Text>}
      <Button className="mt-5 h-12 rounded-xl bg-[#a6332b]" disabled={busy} onPress={submitPin}>
        {busy ? (
          <ActivityIndicator color={theme.colors.onPrimary} />
        ) : (
          <Text className="font-semibold text-[#fff8e9]">Разблокировать</Text>
        )}
      </Button>
      {biometricAvailable && biometricEnabled && (
        <Button
          className="mt-2 h-12 rounded-xl border border-[#e7dcc9] bg-[#f2eadb]"
          disabled={busy}
          onPress={submitBiometrics}
        >
          <Fingerprint size={19} color={theme.colors.primary} />
          <Text className="ml-2 font-semibold text-[#8e2e28]">Отпечаток / Face ID</Text>
        </Button>
      )}
      <Button
        className="mt-3 h-10 rounded-xl"
        disabled={busy}
        onPress={() => void signOut()}
        variant="ghost"
      >
        <Text className="text-sm text-[#756d62]">Выйти из аккаунта</Text>
      </Button>
    </SecurityCard>
  );
};
