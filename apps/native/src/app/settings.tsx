import { BellRing, Fingerprint, LockKeyhole, LogOut, ShieldCheck } from "lucide-react-native";
import { useEffect, useState } from "react";
import { ActivityIndicator, Platform, Pressable, View } from "react-native";

import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Text } from "@/components/ui/text";
import { useAuth } from "@/features/auth/useAuth";
import { AppFrame } from "@/features/navigation/AppFrame";
import {
  clearLocalReminders,
  getReminderItems,
  isLocalReminderEnabled,
  scheduleLocalReminders,
} from "@/features/notifications/localReminders";
import { AnimatedNumber } from "@/features/workspace/AnimatedNumber";
import { useWorkspace } from "@/features/workspace/useWorkspace";
import { theme } from "@/lib/theme";

const SettingsPage = () => {
  const { username, biometricAvailable, biometricEnabled, setBiometricsEnabled, lockNow, signOut } =
    useAuth();
  const workspace = useWorkspace();
  const [remindersEnabled, setRemindersEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void isLocalReminderEnabled().then((value) => {
      if (active) setRemindersEnabled(value);
    });
    return () => {
      active = false;
    };
  }, []);

  const toggleBiometrics = async (enabled: boolean) => {
    setMessage(null);
    setBusy(true);
    try {
      await setBiometricsEnabled(enabled);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Не удалось изменить настройку биометрии.",
      );
    } finally {
      setBusy(false);
    }
  };

  const toggleReminders = async (enabled: boolean) => {
    setMessage(null);
    setBusy(true);
    try {
      if (enabled) {
        if (!workspace.data) throw new Error("Сначала дождитесь загрузки рабочей зоны.");
        const count = await scheduleLocalReminders(workspace.data);
        setRemindersEnabled(true);
        setMessage(
          count
            ? `Включено напоминаний: ${count}. Они обновляются вместе с данными рабочей зоны.`
            : "Напоминания включены. Сейчас нет будущих сроков для уведомлений.",
        );
      } else {
        await clearLocalReminders();
        setRemindersEnabled(false);
        setMessage("Локальные напоминания выключены.");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Не удалось настроить напоминания.");
    } finally {
      setBusy(false);
    }
  };

  const reminderCount = workspace.data ? getReminderItems(workspace.data).length : 0;
  const isNative = Platform.OS !== "web";

  return (
    <AppFrame
      title="Защита"
      subtitle="Безопасность и уведомления на этом устройстве"
      activeTab="settings"
    >
      <View className="rounded-2xl bg-[#202923] p-5">
        <View className="h-11 w-11 items-center justify-center rounded-2xl bg-white/10">
          <ShieldCheck size={22} color="#d8ba92" />
        </View>
        <Text className="mt-3 text-xl font-semibold text-[#fff8ee]">
          Ваша рабочая зона под контролем
        </Text>
        <Text className="mt-2 text-sm leading-6 text-[#d2d6cc]">
          Аккаунт {username ?? "администратора"}. Данные проектов загружаются с сайта после входа;
          PIN и биометрия блокируют приложение на устройстве.
        </Text>
      </View>

      <View className="rounded-2xl border border-[#e4ded2] bg-[#fffdf8] p-4">
        <View className="flex-row items-start gap-3">
          <View className="h-10 w-10 items-center justify-center rounded-xl bg-[#f7e9e2]">
            <Fingerprint size={19} color={theme.colors.primary} />
          </View>
          <View className="min-w-0 flex-1">
            <Text className="text-base font-semibold text-[#252923]">Вход по биометрии</Text>
            <Text className="mt-1 text-sm leading-5 text-[#77776f]">
              Системный отпечаток пальца или распознавание лица, если устройство это поддерживает.
              PIN остаётся резервным способом.
            </Text>
          </View>
          <Switch
            accessibilityLabel="Включить биометрический вход"
            checked={biometricEnabled}
            disabled={!isNative || !biometricAvailable || busy}
            onCheckedChange={(value) => void toggleBiometrics(value)}
          />
        </View>
        {!isNative ? (
          <Text className="mt-3 rounded-xl bg-[#f5f0e7] p-3 text-xs leading-5 text-[#77776f]">
            Биометрия настраивается в установленной версии приложения, не в веб-превью.
          </Text>
        ) : !biometricAvailable ? (
          <Text className="mt-3 rounded-xl bg-[#f5f0e7] p-3 text-xs leading-5 text-[#77776f]">
            На устройстве не обнаружена настроенная биометрия. Сначала добавьте отпечаток или
            распознавание лица в системных настройках.
          </Text>
        ) : null}
      </View>

      <View className="rounded-2xl border border-[#e4ded2] bg-[#fffdf8] p-4">
        <View className="flex-row items-start gap-3">
          <View className="h-10 w-10 items-center justify-center rounded-xl bg-[#f2ebdc]">
            <BellRing size={19} color={theme.colors.warning} />
          </View>
          <View className="min-w-0 flex-1">
            <Text className="text-base font-semibold text-[#252923]">Напоминания на телефоне</Text>
            <Text className="mt-1 text-sm leading-5 text-[#77776f]">
              Сроки задач и проектов, продления и запланированные контакты. Уведомления сохраняются
              на устройстве и сверяются с сервером при обновлении приложения.
            </Text>
          </View>
          <Switch
            accessibilityLabel="Включить напоминания на телефоне"
            checked={remindersEnabled}
            disabled={!isNative || busy || workspace.isLoading}
            onCheckedChange={(value) => void toggleReminders(value)}
          />
        </View>
        {isNative ? (
          <Text className="mt-3 text-xs text-[#8b8b83]">
            Будущих дат для напоминаний: <AnimatedNumber value={reminderCount} />
          </Text>
        ) : (
          <Text className="mt-3 rounded-xl bg-[#f5f0e7] p-3 text-xs leading-5 text-[#77776f]">
            Локальные уведомления работают только в установленной версии на Android или iPhone.
          </Text>
        )}
        {workspace.isError ? (
          <Text className="mt-2 text-xs leading-5 text-[#923b32]">
            Не удалось синхронизировать сроки. Проверьте интернет.
          </Text>
        ) : null}
      </View>

      {message ? (
        <View className="rounded-xl border border-[#e4ded2] bg-[#f5f0e7] p-3">
          <Text className="text-sm leading-5 text-[#55564f]">{message}</Text>
        </View>
      ) : null}
      {busy ? (
        <View className="flex-row items-center justify-center gap-2 py-1">
          <ActivityIndicator size="small" color={theme.colors.primary} />
          <Text className="text-xs text-[#77776f]">Сохраняем настройки…</Text>
        </View>
      ) : null}

      <View className="rounded-2xl border border-[#e4ded2] bg-[#fffdf8] p-4">
        <View className="flex-row items-start gap-3">
          <View className="h-10 w-10 items-center justify-center rounded-xl bg-[#e9eee5]">
            <LockKeyhole size={19} color={theme.colors.success} />
          </View>
          <View className="flex-1">
            <Text className="text-base font-semibold text-[#252923]">PIN-код</Text>
            <Text className="mt-1 text-sm leading-5 text-[#77776f]">
              Приложение запрашивает локальный PIN после сворачивания. Его можно изменить, выйдя из
              аккаунта и войдя снова.
            </Text>
          </View>
        </View>
      </View>

      <View className="gap-2">
        <Button className="h-12 rounded-xl border border-[#e4ded2] bg-[#fffdf8]" onPress={lockNow}>
          <LockKeyhole size={17} color={theme.colors.primary} />
          <Text className="ml-2 font-semibold text-[#7e302b]">Заблокировать приложение</Text>
        </Button>
        <Pressable
          accessibilityRole="button"
          className="flex-row items-center justify-center gap-2 rounded-xl px-4 py-3"
          onPress={() => void signOut()}
        >
          <LogOut size={16} color="#77776f" />
          <Text className="text-sm font-medium text-[#77776f]">Выйти из аккаунта</Text>
        </Pressable>
      </View>
    </AppFrame>
  );
};

export default SettingsPage;
